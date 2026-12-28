// Where would the robot stand if somebody sent it to this spot?
const NEAR = 0.22 // metres it may stop short of the spot: beside a wall its middle cannot be any closer

/**
 * @param roam world.reach(home): 1 wherever the middle of this robot can get to
 * @returns { at: [x, y], free }, or null where there is no floor. `free` is false where this robot cannot go.
 */
export function standing(world, roam, [x, y]) {
  const { cell, nx, ny, x0, y0 } = world,
    here = world._c(x, y),
    r = Math.ceil(NEAR / cell)
  if (here < 0 || world.room[here] < 0) return null
  if (roam[here]) return { at: [x, y], free: true }
  const i = here % nx,
    j = (here - i) / nx
  let best = -1,
    least = r * r + 1
  for (let q = Math.max(0, j - r); q <= Math.min(ny - 1, j + r); q++)
    for (let p = Math.max(0, i - r); p <= Math.min(nx - 1, i + r); p++) {
      const d = (p - i) ** 2 + (q - j) ** 2
      if (d < least && roam[q * nx + p]) {
        least = d
        best = q * nx + p
      }
    }
  if (best >= 0) return { at: [x0 + ((best % nx) + 0.5) * cell, y0 + (Math.floor(best / nx) + 0.5) * cell], free: true }
  return world.solid[here] ? null : { at: [x, y], free: false }
}
