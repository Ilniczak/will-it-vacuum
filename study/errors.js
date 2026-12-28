// Position errors to put into a robot that otherwise knows exactly where it is. Either made up, all of them as big as one likes; what
// differs is how they hang together: new every time, slowly changing, tied to a place, wandering off.
//
//   white      drawn anew at every look, the way some papers on cleaning paths test their robots
//   ar         forgets itself gradually: after `tau` seconds a share of 1/e is left
//   field      belongs to the place: a smooth random landscape, `length` metres from one hill to the next slope
//   walk       a random walk that starts at nothing
//   offset     always the same, in a direction that chance picks
//
// Or recorded from a robot that finds its place itself, and put in once more: in their own order, shuffled, or by place.
import { SENSES } from '../src/noise.js'
import { random, wrap } from '../src/vacuum.js'

export const LOOK = 0.2 // seconds between two draws: once per turn of the laser
const HALF_DEGREE = Math.PI / 360,
  WAVES = 64

/** Normally distributed numbers from a seed: the sum of twelve even ones. No logarithm, so every computer gets the same digits. */
export function normal(seed) {
  const u = random(seed)
  return () => {
    let sum = -6
    for (let k = 0; k < 12; k++) sum += u()
    return sum
  }
}
// The same goes for e to the power of -x.
function fading(x) {
  let sum = 1
  for (let k = 40; k > 0; k--) sum = 1 + (x / k) * sum
  return 1 / sum
}

/** Another seed for every combination of names and numbers, the same one every time. */
export function seedOf(...parts) {
  let h = 0x811c9dc5
  for (const ch of parts.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193)
  return h >>> 0
}

export class PoseError {
  /**
   * @param kind    see above
   * @param sd      metres, for x and y each
   * @param turn    the same for the heading, in radians
   * @param tau     seconds, for `ar`
   * @param length  metres, for `field`
   * @param span    seconds over which a `walk` has the size asked for
   */
  constructor({ kind, sd = 0.03, turn = HALF_DEGREE, seed = 1, tau = 0, length = 1, span = 3600 }) {
    const N = (this.normal = normal(seed)),
      u = random(seed + 1)
    Object.assign(this, { kind, size: [sd, sd, turn], scale: [1, 1, 1] })
    this.keep = kind === 'ar' ? fading(LOOK / tau) : 0
    if (kind === 'field')
      this.waves = this.size.map(() =>
        Array.from({ length: WAVES }, () => [N() / length, N() / length, 2 * Math.PI * u()])
      )
    if (kind === 'offset') {
      const a = 2 * Math.PI * u()
      this.fixed = [sd * Math.SQRT2 * Math.cos(a), sd * Math.SQRT2 * Math.sin(a), 0]
    }
    this.known = [new Float64Array(4096), new Float64Array(4096), new Float64Array(4096)] // one draw after the other
    this.drawn = 0
    if (kind === 'walk') {
      const n = Math.ceil(span / LOOK)
      this._draw(n)
      this.scale = this.size.map((s, k) => s / rms(this.known[k].subarray(0, n)))
    }
  }

  _draw(until) {
    const { kind, normal: N, size, keep } = this,
      fresh = Math.sqrt(1 - keep * keep)
    if (until > this.known[0].length)
      this.known = this.known.map((a) => {
        const more = new Float64Array(Math.max(until, 2 * a.length))
        more.set(a)
        return more
      })
    for (; this.drawn < until; this.drawn++)
      for (let k = 0; k < 3; k++) {
        const last = this.drawn ? this.known[k][this.drawn - 1] : 0
        this.known[k][this.drawn] =
          kind === 'walk'
            ? this.drawn && last + N()
            : kind === 'ar' && this.drawn
              ? keep * last + fresh * size[k] * N()
              : size[k] * N()
      }
  }

  /** The error [x, y, heading] at a moment and a place. Any moment can be asked for again and gives the same answer. */
  at(time, x, y) {
    if (this.fixed) return this.fixed
    if (this.kind === 'field')
      return this.waves.map((waves, k) => {
        let sum = 0
        for (const [a, b, c] of waves) sum += Math.cos(a * x + b * y + c)
        return sum * Math.sqrt(2 / WAVES) * this.size[k] * this.scale[k]
      })
    const i = Math.floor(time / LOOK + 1e-6)
    if (i >= this.drawn) this._draw(i + 1)
    return [0, 1, 2].map((k) => this.known[k][i] * this.scale[k])
  }

  /**
   * Makes the error exactly as big as asked for on this way. Slow errors and wide landscapes have so few independent draws in one run
   * that chance alone would make some of them half as big as others.
   */
  fit(track) {
    const sum = [0, 0, 0]
    for (const [t, x, y] of track) this.at(t, x, y).forEach((e, k) => (sum[k] += e * e))
    const [x, y, th] = sum.map((s) => s / track.length),
      flat = this.size[0] / Math.sqrt((x + y) / 2 || 1)
    this.scale = [this.scale[0] * flat, this.scale[1] * flat, (this.scale[2] * this.size[2]) / Math.sqrt(th || 1)]
    return this
  }
}
const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length)

/** How big recorded errors are, in the form a filter wants it: for x and y each, and for the heading. */
function sizeOf(record) {
  const [x, y, turn] = [0, 1, 2].map((k) => rms(record.map((e) => e[k]))),
    flat = Math.hypot(x, y) / Math.SQRT2
  return [flat, flat, turn]
}

const SEAM = 5 // looks, one second: over so many a soft seam goes from one block to the next

/**
 * The errors of an earlier run once more, one for every look: [[x, y, heading], ...]. A run may last longer than the recording. Then that is
 * played backwards, then forwards again, so nothing jumps where it ends, and every such stretch holds each error exactly once.
 */
export class Replay {
  /**
   * @param block  seconds that stay together while their order is shuffled, every stretch anew; 0 leaves them in their own order
   * @param soft   goes over from one block to the next in a second and not at once
   * @param begin  the share of the recording that is skipped at first. A recording starts in the dock, where the error is still nothing
   */
  constructor(record, { block = 0, soft = false, begin = 0, seed = 1 } = {}) {
    Object.assign(this, { record, looks: Math.round(block / LOOK), soft, luck: random(seed), size: sizeOf(record) })
    // What was skipped comes when the recording is played backwards.
    this.played = begin ? record.slice(Math.floor(begin * record.length)) : []
    this.stretches = begin ? 1 : 0
  }

  at(time) {
    const i = Math.floor(time / LOOK + 1e-6)
    while (i >= this.played.length) this._stretch()
    return this.played[i]
  }

  _stretch() {
    const { record, looks, soft, luck, played } = this,
      part = this.stretches++ % 2 ? record.toReversed() : record,
      blocks = []
    if (!looks) return played.push(...part)
    // Chance says where the first seam is.
    for (let from = 0, to = 1 + Math.floor(luck() * looks); from < part.length; from = to, to += looks)
      blocks.push(part.slice(from, to))
    for (let i = blocks.length - 1; i > 0; i--) {
      const k = Math.floor(luck() * (i + 1))
      ;[blocks[i], blocks[k]] = [blocks[k], blocks[i]]
    }
    for (const block of blocks) {
      const last = soft && played.at(-1)
      block.forEach((e, k) =>
        played.push(last && k < SEAM ? e.map((v, q) => last[q] + ((v - last[q]) * (k + 1)) / (SEAM + 1)) : e)
      )
    }
  }
}

/**
 * The same errors where they were made and not when: at every place the mean of those recorded around it, by a bell curve of 15 cm that gets
 * wider where that robot never was. A mean is smaller than what it is made of, so all of it is scaled back to the recorded size.
 * @param track  where the robot really was at every one of these looks, [[x, y], ...]
 */
export function byPlace(record, track) {
  const WIDE = 0.15,
    BOX = 0.3,
    boxes = new Map(),
    key = (i, j) => i * 100003 + j,
    boxOf = (v) => Math.floor(v / BOX)
  track.forEach(([x, y], k) => {
    const box = key(boxOf(x), boxOf(y))
    if (!boxes.has(box)) boxes.set(box, [])
    boxes.get(box).push(k)
  })
  const around = (x, y) => {
      for (let far = 1; ; far++) {
        const sum = [0, 0, 0]
        let all = 0
        for (let j = -far; j <= far; j++)
          for (let i = -far; i <= far; i++)
            for (const k of boxes.get(key(boxOf(x) + i, boxOf(y) + j)) ?? []) {
              const d2 = (track[k][0] - x) ** 2 + (track[k][1] - y) ** 2,
                w = fading(d2 / (2 * (far * WIDE) ** 2))
              all += w
              for (let q = 0; q < 3; q++) sum[q] += w * record[k][q]
            }
        if (all > 1e-6) return sum.map((s) => s / all)
      }
    },
    size = sizeOf(record),
    smooth = sizeOf(track.map(([x, y]) => around(x, y))),
    scale = size.map((s, q) => (smooth[q] ? s / smooth[q] : 0))
  return { size, at: (time, x, y) => around(x, y).map((v, q) => v * scale[q]) }
}

/**
 * The error as a localiser for a robot: the answer of `locate`, see src/vacuum.js.
 * @param split  'steering': the robot steers by the wrong position, but its map is told the truth. 'both' halves are wrong otherwise
 * @param per    a new draw every so many seconds, or 'metre' for one per metre driven
 */
export function locator(error, { split = 'both', per = LOOK } = {}) {
  let driven = 0,
    last = null
  const wrong = ({ time, truth: { x, y, th } }) => {
    if (last) driven += Math.hypot(x - last[0], y - last[1])
    last = [x, y]
    const draw = Math.floor((per === 'metre' ? driven : time / per) + 1e-6),
      [ex, ey, et] = error.at(per === LOOK ? time : draw * LOOK, x, y)
    return { x: x + ex, y: y + ey, th: th + et }
  }
  return split === 'both' ? wrong : { steering: wrong, map: ({ truth }) => truth }
}

/**
 * The same with a filter behind it, as any robot would have one: between two looks it goes by its wheels, and of each new position it
 * takes over as much as that is worth beside them. One Kalman filter for the place and one for the heading. They know how big the noise
 * is and how far wheels of this kind go astray.
 * @param find  a localiser, as locator() returns it for both halves of the robot
 */
export function fused(find, { size: [sd, , turn] }, wheels = SENSES.vacuum) {
  let at = null,
    was = null,
    place = 0, // variances: it starts in its dock and knows where that is
    heading = 0
  return (moment) => {
    const seen = find(moment),
      now = moment.wheels
    if (was) {
      const turned = wrap(now.th - was.th),
        dx = now.x - was.x,
        dy = now.y - was.y,
        way = Math.hypot(dx, dy),
        off = at.th - was.th,
        [c, s] = [Math.cos(off), Math.sin(off)]
      heading += (wheels.track * turned) ** 2 + (2 * wheels.slip ** 2 * way) / 0.23 ** 2
      place += (wheels.size * way) ** 2 + wheels.slip ** 2 * way + way * way * heading
      const [p, h] = [place / (place + sd * sd), heading / (heading + turn * turn)],
        [x, y, th] = [at.x + c * dx - s * dy, at.y + s * dx + c * dy, at.th + turned]
      at = { x: x + p * (seen.x - x), y: y + p * (seen.y - y), th: wrap(th + h * wrap(seen.th - th)) }
      place *= 1 - p
      heading *= 1 - h
    } else at = { ...moment.truth }
    was = now
    return { ...at }
  }
}
