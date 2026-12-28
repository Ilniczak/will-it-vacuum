// Runs one robot as fast as it can and takes notes, so that the page can play the race back at any speed and all robots stay in step.
// Used by worker.js for our own racers and by cage.js for the visitor's.
import { inDock } from '../brains/pilot.js'
import { STEP } from '../vacuum.js'
import { Judge } from '../judge.js'

export const LIMIT = 3600 // seconds a race lasts: about as long as a battery
export const EVERY = 2 // ticks between two notes
// Numbers in a note: where the robot really is (x, y, heading), the share of the floor really cleaned, metres driven, bumps, and from OWN on
// where it believes it is (x, y, heading) and the share it believes it has cleaned.
export const NOTE = 10
export const OWN = 6

export class Runner {
  /** @param floor  the Floor of this flat, see judge.js */
  constructor(robot, floor) {
    this.robot = robot
    this.judge = new Judge(robot, floor)
    this.over = null // { why: 'done' | 'failed' | 'limit', docked, time } once it has stopped
    this.notes = []
    this._note()
  }

  get time() {
    return this.over ? Infinity : this.robot.time
  }

  _note() {
    const { robot: r, judge } = this,
      { x, y, th } = judge.last
    this.notes.push(x, y, th, judge.share, r.travelled, r.bumps, r.x, r.y, r.th, judge.believed)
  }

  /** Steps until a moment in the race, or for `ms` of real time. Returns what is new since the last call. */
  advance(until, ms, now) {
    const r = this.robot,
      stop = now() + ms
    while (!this.over && r.time < until) {
      r.step()
      this.judge.look()
      const why = r.phase === 'done' || r.phase === 'failed' ? r.phase : r.time >= LIMIT - STEP / 2 ? 'limit' : null
      if (r.tick % EVERY === 0 || why) this._note()
      if (why) this.over = { why, time: r.time, docked: inDock(r), error: r.error }
      if (now() > stop) break
    }
    const notes = Float32Array.from(this.notes)
    this.notes = []
    return { notes, over: this.over }
  }
}
