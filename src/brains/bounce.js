// The way the first robot vacuums worked: go straight, hit something, turn somewhere else. Luck does the rest.
// They had no laser, only a springy bumper, so every turn here starts with a real touch: hundreds of them in an hour is normal.
export const laser = false

export default function* bounce(robot) {
  while (true) {
    yield* robot.untilBump()
    yield* robot.back()
    yield* robot.turn(90 + 180 * robot.random())
  }
}
