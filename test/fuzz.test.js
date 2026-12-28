// The robot in flats nobody has looked at first. Whatever comes, it has to clean, come home and touch nothing, and it may not take for
// ever. Goes on for FUZZ seconds (20 if not said otherwise), so a slow machine tries fewer flats: FUZZ=600 node --test test/fuzz.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { generate } from '../src/plan/generate.js'
import { Robot } from '../src/robot.js'
import { robotOf } from '../src/spec.js'
import { worldFrom } from '../src/world.js'

const SECONDS = Number(process.env.FUZZ) || 20,
  FIRST = 3000, // the robot was made with the flats before 1000, and those of the study (1001 to 1120) are not to be looked at
  SIZES = [
    [34, 9.5],
    [28, 8],
    [42, 10]
  ]

/** Flat after flat for a part of the time, at least three. `ask` says what is wanted of a robot when it is done. */
function many(t, seconds, options, ask) {
  const end = performance.now() + seconds * 1000
  let runs = 0,
    floor = 0,
    least = 1
  for (; runs < 3 || performance.now() < end; runs++) {
    const seed = FIRST + runs,
      size = SIZES[runs % SIZES.length],
      which = `flat ${seed}, robot ${size.join(' x ')} cm`,
      robot = new Robot(worldFrom(generate(seed), robotOf(...size)), { seed, ...options }),
      area = robot.targetAll * 0.0025
    // Ten minutes and one more for every square metre is twice what it needs.
    while (robot.phase !== 'done' && robot.time < 600 + 60 * area) robot.step()
    assert.equal(robot.outcome, 'docked', `${which}: ${robot.phase} after ${Math.round(robot.time / 60)} minutes`)
    ask(robot, which, robot.travelled / area)
    floor += area
    least = Math.min(least, robot.progress)
  }
  t.diagnostic(`${runs} flats, ${Math.round(floor)} m², at least ${(least * 100).toFixed(1)}% cleaned`)
}
const cleaned = (robot, least, which) =>
  assert.ok(robot.progress > least, `${which}: cleaned ${(robot.progress * 100).toFixed(1)}%`)

test(`made-up flats for ${SECONDS / 2} s: always clean, always home, never a bump`, (t) => {
  many(t, SECONDS / 2, {}, (robot, which, way) => {
    assert.ok(Math.hypot(robot.x - robot.home.x, robot.y - robot.home.y) < 0.03, `${which}: not quite in its dock`)
    assert.equal(robot.bumps, 0, `${which}: ran into something`)
    cleaned(robot, 0.97, which)
    assert.ok(way < 9, `${which}: ${way.toFixed(1)} m for every square metre`)
  })
})

test(`the same for ${SECONDS / 2} s with poor senses, finding its own way: nearly as good`, (t) => {
  many(t, SECONDS / 2, { sense: 'vacuum', locate: 'scan' }, (robot, which, way) => {
    assert.ok(robot.charging, `${which}: its contacts do not touch those of the dock`)
    assert.ok(robot.bumps <= 10, `${which}: ran into something ${robot.bumps} times`)
    cleaned(robot, 0.94, which)
    assert.ok(way < 11, `${which}: ${way.toFixed(1)} m for every square metre`)
  })
})
