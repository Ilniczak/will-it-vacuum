// Lanes, like mowing a lawn: along the dirty floor, one step aside,
// and back. When a lane comes out clean, off to the nearest dirt.
// It is like BA*, but the published one, with its board of tiles,
// is ba.js.
export default function* snake(robot) {
  let spot,
    side = 90 // the next turn: 90 is right, -90 is left
  while ((spot = robot.dirty())) {
    yield* robot.goTo(spot)
    yield* robot.face(Math.round(robot.heading / 90) * 90)
    while ((yield* robot.sweep()) > 0.3) {
      yield* robot.turn(side)
      yield* robot.forward(robot.brush - 0.03)
      yield* robot.turn(side)
      side = -side
    }
  }
  yield* robot.dock()
}
