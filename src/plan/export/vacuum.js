// The little vacuum that comes with the simulator files, in numbers: the same body the browser drives, from the same spec.
import { SCAN_EVERY, STEP, RANGE, V_MAX, W_MAX } from '../../vacuum.js'

/** Sizes in metres, x forward, y to the left, z up, the origin on the floor between the wheels. */
export function body({ radius, lidarHeight }) {
  const clear = 0.012, // under the shell
    wheel = Math.min(0.033, lidarHeight / 2 - 0.004), // below the laser
    track = 2 * (radius - 0.045),
    shell = Math.max(clear + 0.01, lidarHeight - 0.012) // the turret with the laser stands on it
  return {
    clear,
    shell,
    turret: 0.045,
    wheel: { r: wheel, width: 0.018, y: track / 2 },
    caster: { r: clear, x: radius - 0.035 },
    track,
    mass: 3,
    lead: 0.02, // the weight sits a little ahead of the wheels, on the caster
    range: RANGE,
    hz: 1 / (SCAN_EVERY * STEP),
    v: V_MAX,
    w: W_MAX
  }
}

/** Inertia of a standing cylinder: [about x and y, about z]. */
export const inertia = (m, r, h) => [(m * (3 * r * r + h * h)) / 12, (m * r * r) / 2]
