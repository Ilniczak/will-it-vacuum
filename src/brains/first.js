// Your robot's brain. It starts in its dock and knows nothing
// about the flat. It has a laser, a bumper and a brush.
// Change anything you like and press Run.
export default function* first(robot) {
  while (robot.time < 40 * 60) {
    // Straight on, until something is in the way.
    yield* robot.forward()

    // Turn somewhere else, at random. Then a little more,
    // while there is no space or the floor there is clean.
    yield* robot.turn(90 + 180 * robot.random())
    for (let k = 0; k < 12; k++) {
      if (robot.ahead > 0.5 && !robot.cleaned(robot.point(0.5))) break
      yield* robot.turn(30)
    }
  }

  // Forty minutes are up: home, before the battery is empty.
  yield* robot.dock()
}
