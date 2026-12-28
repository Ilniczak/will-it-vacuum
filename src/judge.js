// Keeps the score of one robot, from outside and in squares of 1 cm: what it has really cleaned, what it believes it has, and how it drove.
// The pages and tools/bench.mjs ask here, the study and the bridges ask the Floor it is made of, so they cannot disagree. A robot never sees
// any of it.
import { Floor } from './score.js'
import { truthOf, wrap } from './vacuum.js'

const CORNER = Math.PI / 4, // changing direction by more than this
  WITHIN = 0.1 // on so many metres is a turn

export class Judge {
  /** @param floor  the Floor of this flat for this size of robot, if somebody has it already: it takes a moment to work out */
  constructor(robot, floor = new Floor(robot.world, robot.home)) {
    this.robot = robot
    this.real = floor.again()
    this.own = robot.lost ? floor.again() : this.real // a robot that always knows its place cannot be wrong about this
    this.turns = 0
    this.from = truthOf(robot)
    this.last = this.from
    this.gone = 0
    this._sweep(this.from)
  }

  /** After every step of the robot. */
  look() {
    const at = truthOf(this.robot),
      way = Math.hypot(at.x - this.last.x, at.y - this.last.y)
    this.last = at
    if (way || this.own !== this.real) this._sweep(at)
    if ((this.gone += way) < WITHIN) return
    if (Math.abs(wrap(at.th - this.from.th)) > CORNER) this.turns++
    this.from = at
    this.gone = 0
  }

  _sweep({ x, y }) {
    this.real.sweep(x, y)
    if (this.own !== this.real) this.own.sweep(this.robot.x, this.robot.y)
  }

  /** The part of the floor this robot can reach that is clean, 0 to 1. */
  get share() {
    return this.real.share
  }
  /** The same in the robot's own opinion. */
  get believed() {
    return this.own.share
  }
  /** Square metres of that floor that are clean. */
  get area() {
    return this.real.done * this.real.cell ** 2
  }
  /** How many of these squares there are to clean in every room, and how many of them are clean. */
  get targets() {
    return [...this.real.squares.subarray(2)]
  }
  get rooms() {
    return [...this.real.clean.subarray(2)]
  }
  /** Metres between where it is and where it believes it is. */
  get off() {
    return Math.hypot(this.robot.x - this.last.x, this.robot.y - this.last.y)
  }
  /** The part of all bare floor in the flat that is clean, whether this robot can get there or not. */
  get ofAll() {
    const { floor, swept } = this.real
    let all = 0,
      clean = 0
    for (let c = 0; c < floor.length; c++) {
      all += floor[c]
      clean += floor[c] & swept[c]
    }
    return clean / all
  }
  /** How much of its way went over floor that was clean already: 0 for none of it, 1 if it has cleaned everything twice. */
  get overlap() {
    const { swept, cell, brush } = this.real
    return (this.robot.travelled * 2 * brush) / (swept.reduce((sum, v) => sum + v, 0) * cell * cell) - 1
  }
}
