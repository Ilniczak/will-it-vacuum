// Looks at its own map and always heads for the nearest floor it has not cleaned. Simple, thorough, and it wastes a lot of turns.
export default function* greedy(robot) {
  let spot
  while ((spot = robot.dirty())) {
    yield* robot.goTo(spot)
    yield* robot.sweep() // while the floor in front is still dirty, going straight on is cheaper than thinking again
  }
  yield* robot.dock()
}
