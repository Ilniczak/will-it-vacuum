// What a robot's senses add to the truth: wheels that are never quite as big as the book says, on a floor that gives a little, and a
// laser that is a few millimetres off up close and a few centimetres far away. We found no published figure for the wheels of a real
// robot vacuum, so all these sets are choices, and only `stress` was fitted to a robot. Where a number comes from is written beside it.
import { random } from './steady.js'

/**
 * Wheels: `size` and `track` are how far the size of each wheel and the distance between them are off for a whole run, as standard
 * deviations; `slip` is the random part, in metres after one metre, and grows with the square root of the way. That is the form Siegwart
 * and Nourbakhsh give it (variance in proportion to the way) with the two causes Borenstein and Feng found to matter most indoors.
 * Laser: the standard deviation of a reading is `least` metres or `share` of the distance, whichever is more; `scale` is how far all
 * distances of a run are off, as a standard deviation; `lost` is the part of the rays that never come back. `turns`: the laser needs
 * its fifth of a second for one turn, and the robot does not stand still meanwhile.
 */
export const SENSES = {
  // What flatbot had before it could lose its way: exact wheels, and a laser that sees all around at once, to 12 mm.
  ideal: null,
  // Wheels measured one by one in the factory and a better laser. A choice.
  good: { size: 0.005, track: 0.01, slip: 0.002, least: 0.005, share: 0.01, scale: 0.005, lost: 0.01, turns: true },
  // A cheap robot. A choice, on the careful side: along the ways the Creates below drove, its wheels are off by half as much as theirs
  // after five metres. The laser is between an RPLIDAR A1 (1 to 2.5 % of the distance; we have seen that only quoted) and an LDS-01
  // (10 mm, from half a metre on 3.5 %, says its maker).
  vacuum: { size: 0.01, track: 0.03, slip: 0.005, least: 0.01, share: 0.015, scale: 0.01, lost: 0.02, turns: true },
  // Wheels: `slip` is our own fit to 5 km that iRobot Creates drove under motion capture (the raw data of UTIAS MR.CLAM, Leung et al.
  // 2011). What was logged there are the speeds they were told to drive, not what their wheels counted, so a real one should be better
  // than this. The laser is as poor as an LDS-01, which would only see 3.5 m; this one sees as far as the others.
  stress: { size: 0.01, track: 0.05, slip: 0.025, least: 0.01, share: 0.035, scale: 0.01, lost: 0.05, turns: true }
}

/** The distance between the wheels, by the only robot of this kind we know it of: 235 mm under a Create 2, which is 34 cm wide. */
export const trackOf = ({ radius }) => 1.38 * radius

/** Normally distributed numbers from evenly distributed ones. The sum of twelve has the variance 1, and it needs no logarithm. */
export const normal = (rnd) => () => {
  let sum = -6
  for (let k = 0; k < 12; k++) sum += rnd()
  return sum
}

/** The senses of one robot in one run. The same seed gives the same faults and the same luck. */
export class Senses {
  constructor(name, seed, track) {
    const kind = SENSES[name]
    if (!kind) throw new Error(`No such senses: ${name}. There are ${Object.keys(SENSES).join(', ')}`)
    // Three separate streams, so that a longer way does not change what the laser sees.
    const [fault, road, light] = [1, 2, 3].map((k) => normal(random(Math.imul(seed, 7919) + k)))
    Object.assign(this, kind, { road, light, luck: random(Math.imul(seed, 7919) + 4) })
    this.left = 1 + kind.size * fault()
    this.right = 1 + kind.size * fault()
    this.gauge = track * (1 + kind.track * fault()) // how far apart the robot's book-keeping should put them
    this.track = track
    this.stretch = 1 + kind.scale * fault()
  }

  /** What the wheels count while the robot drives `way` metres and turns by `turn`: [way, turn]. */
  odometry(way, turn) {
    const { track, slip, road } = this,
      half = (turn * track) / 2,
      feel = (d, size) => d * size + slip * Math.sqrt(Math.abs(d)) * road(),
      left = feel(way + half, this.left),
      right = feel(way - half, this.right)
    return [(left + right) / 2, (left - right) / this.gauge]
  }

  /** What the laser says about something `r` metres away, -1 if it says nothing. */
  range(r) {
    if (this.luck() < this.lost) return -1
    return Math.max(0.01, r * this.stretch + Math.max(this.least, this.share * r) * this.light())
  }

  /** The standard deviation of a reading, as the maker of the laser states it. A robot may know that much about itself. */
  spread(r) {
    return Math.max(this.least, this.share * r)
  }
}
