// The robot's steps arrive from the worker in bursts. They are replayed here a touch behind, so that it glides. The numbers that came with
// them wait until the robot in the picture is there too: nobody is told that it has docked while it is still seen driving.
import { STEP } from '../vacuum.js'

const BEHIND = 0.09 // seconds of real time to stay behind the simulation

export class Playback {
  /**
   * @param drive  called with { x, y, th } and, if the robot may be wrong about its place, the same as it believes it: for every step of the
   *               way, and for the places between two steps
   * @param tell   called with the news that came with some steps when the last of them is on the screen
   */
  constructor(drive, tell) {
    this.drive = drive
    this.tell = tell
    this.clear()
  }

  clear() {
    this.steps = []
    this.news = [] // { at: the number of the step it belongs to, m }
    this.at = 0
  }
  /** @param poses  x, y, heading, x, ... and `own` the same as the robot believed it, or nothing */
  push(poses, own, m) {
    for (let i = 0; i < poses.length; i += 3) this.steps.push([poseAt(poses, i), own ? poseAt(own, i) : null])
    this.news.push({ at: this.steps.length - 1, m })
  }
  /** True when everything that was sent has been shown. */
  get idle() {
    return this.steps.length < 3 && !this.news.length
  }

  /**
   * @param gap    seconds since the last picture
   * @param speed  how many times faster than life
   * @param rush   skipping ahead: show whatever there is, as fast as it can be drawn
   */
  advance(gap, speed, rush) {
    const { steps } = this
    if (steps.length > 1) {
      if (rush) this.at += Math.max(4, steps.length / 4)
      else {
        const want = (speed * BEHIND) / STEP + 1,
          off = (steps.length - this.at - want) / want
        this.at += ((gap * speed) / STEP) * (1 + Math.max(-0.6, Math.min(1.5, off * 0.5)))
        if (steps.length - this.at > want * 5) this.at = steps.length - want
      }
      this.at = Math.min(this.at, steps.length - 1.001)
      const whole = Math.max(0, Math.floor(this.at))
      for (let k = 1; k <= whole; k++) this.drive(...steps[k])
      steps.splice(0, whole)
      this.at -= whole
      for (const n of this.news) n.at -= whole
      const [a, b] = steps,
        f = Math.max(0, this.at)
      this.drive(between(a[0], b[0], f), a[1] && b[1] && between(a[1], b[1], f))
    }
    while (this.news.length && this.news[0].at <= this.at + 1.01) this.tell(this.news.shift().m)
  }
}

const poseAt = (list, i) => ({ x: list[i], y: list[i + 1], th: list[i + 2] }),
  between = (a, b, f) => ({
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    th: a.th + Math.atan2(Math.sin(b.th - a.th), Math.cos(b.th - a.th)) * f
  })
