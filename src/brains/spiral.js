// What robots did before they had maps: bounce around, draw a growing spiral wherever there seems to be space, or follow a wall.
// Such a robot feels its bumper and, with one short-sighted eye on its right side, the wall next to it. Nothing else, so it bumps a lot.
// These are the three habits iRobot's patents describe for the first Roombas; when to change between them is our guess. It is neither
// Spiral-STC, which is stc.js, nor any other published way to fill a floor with spirals.
export default function* spiral(robot) {
  while (true) {
    const way = yield* robot.untilBump(1.5)
    if (way > 1.4)
      yield* outwards(robot) // a long way without a touch: this must be open floor
    else if (robot.random() < 0.25) yield* alongTheWall(robot, 20 + 40 * robot.random())
    yield* robot.back()
    yield* robot.turn(90 + 180 * robot.random())
  }
}

function* outwards(robot) {
  for (let r = 0.1; !robot.bumped; r += 0.0006 / r) {
    robot.drive(0.3, (0.3 / r / Math.PI) * 180) // the circles grow by 25 cm a lap, a little less than the brush is wide
    yield
  }
}

// Keeps the wall 2 cm away on its right. The eye looks a little forward, so it sees a corner before the body gets there.
function* alongTheWall(robot, seconds) {
  yield* robot.back()
  yield* robot.turn(-90)
  for (let end = robot.time + seconds; robot.time < end;) {
    robot.drive(0.25, Math.max(-60, (Math.min(robot.look(60), 0.25) - 0.05) * 400))
    yield
    if (!robot.bumped) continue
    yield* robot.back()
    yield* robot.turn(-40)
  }
}
