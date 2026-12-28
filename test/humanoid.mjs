// Shared by the humanoid tests: flats, a robot in them, and a stopwatch that also watches the body.
import fs from 'node:fs'
import { Home } from '../src/humanoid/home.js'
import { Humanoid } from '../src/humanoid/humanoid.js'
import { understand } from '../src/humanoid/speech.js'
import { homeFrom } from '../src/plan/home.js'
import { check, expand } from '../src/plan/plan.js'

const read = (id) => JSON.parse(fs.readFileSync(new URL(`../plans/${id}.json`, import.meta.url)))
export const homeIn = (plan) => new Home(...homeFrom(expand(check(plan))))
const kept = new Map()
/** The home in one of the drawn flats. Robots change nothing in it, so all tests share one. */
export const home = (id = 'two-bedroom') => {
  if (!kept.has(id)) kept.set(id, homeIn(read(id)))
  return kept.get(id)
}

/** How deep a point is inside walls or furniture, in metres. */
const inside = (home, [x, y, z]) => {
  if (home.height(x, z) < y + 0.02) return 0
  for (let r = 0.01; r < 0.3; r += 0.01)
    for (let a = 0; a < 12; a++)
      if (home.height(x + Math.cos((a * Math.PI) / 6) * r, z + Math.sin((a * Math.PI) / 6) * r) < y + 0.02) return r
  return 0.3
}

/** Say something, let the robot finish, and report the worst that happened to its body on the way. */
export function run(robot, text, limit = 900) {
  const bad = robot.command(typeof text === 'string' ? understand(text, robot.home) : text),
    end = robot.time + limit,
    w = { bad, clear: 9, slip: 0, joint: 0, hand: 0, load: 0, tilt: 0, deep: 0, twins: 0, time: robot.time }
  let feet = robot.feet.map((f) => ({ ...f })),
    palms = robot.pose.palms.map((p) => p.pos)
  while ((robot.goals.length || robot.busy) && robot.time < end) {
    robot.step()
    w.clear = Math.min(w.clear, robot.home.clearance(robot.x, robot.y))
    w.joint = Math.max(w.joint, robot.pose.miss)
    w.load = Math.max(w.load, robot.hands.filter((h) => h.item).length)
    robot.feet.forEach((f, i) => {
      if (!f.swing && !feet[i].swing) w.slip = Math.max(w.slip, Math.hypot(f.x - feet[i].x, f.y - feet[i].y))
    })
    feet = robot.feet.map((f) => ({ ...f }))
    robot.pose.palms.forEach((p, i) => {
      w.hand = Math.max(w.hand, Math.hypot(...p.pos.map((v, k) => v - palms[i][k])) * 60)
    })
    palms = robot.pose.palms.map((p) => p.pos)
    for (const p of palms) w.deep = Math.max(w.deep, inside(robot.home, p))
    const lying = Object.values(robot.where).filter((s) => s !== 'hand')
    w.twins = Math.max(w.twins, lying.length - new Set(lying).size)
    for (const h of robot.hands)
      if (h.item && h.item !== 'can') w.tilt = Math.max(w.tilt, Math.acos(Math.min(1, robot.poses[h.item].axes[1][1])))
  }
  w.time = robot.time - w.time
  w.events = robot.events.splice(0)
  w.finished = !robot.goals.length && !robot.busy
  return w
}
/** Everything a job may do to the body and must not: a list of complaints, empty when all is well. */
export const faults = (robot, w) =>
  [
    [!w.finished, 'did not finish'],
    [w.clear < 0.25, `body ${w.clear.toFixed(3)} m from furniture`],
    [w.slip >= 1e-9, `a standing foot slid ${w.slip}`],
    [w.joint >= 0.002, `limbs out of reach by ${(w.joint * 1000).toFixed(1)} mm`],
    [robot.miss >= 0.002, `hand missed by ${(robot.miss * 1000).toFixed(1)} mm`],
    [w.hand >= 4, `hand jerked at ${w.hand.toFixed(1)} m/s`],
    [w.deep > 0.05, `a hand ${(w.deep * 100).toFixed(0)} cm inside furniture`],
    [w.twins, 'two things on one spot'],
    [w.load > 2, 'three things in two hands'],
    [w.tilt >= 0.2, `a thing tilted ${w.tilt.toFixed(2)} rad`],
    [w.events.some((e) => e.kind === 'stuck'), 'found no order for the job']
  ].flatMap(([broken, what]) => (broken ? [what] : []))
/** Which place a thing is at. */
export const at = (robot, item) => robot.where[item].split(':')[0]
export const robot = (home, seed) => new Humanoid(home, { seed })
