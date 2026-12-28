// Starts body.py with a flat in it and talks to it: MuJoCo from Node, one question at a time.
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { SCAN_EVERY } from '../../src/vacuum.js'
import { FORMATS } from '../../src/plan/export.js'
import { Mission } from '../far.js'

const BODY = path.join(import.meta.dirname, 'body.py'),
  RAY = Math.PI / 180

/** Is there a Python with MuJoCo? Returns its version, or null. */
export const version = (python) =>
  new Promise((done) => {
    const p = spawn(python, ['-c', 'import mujoco; print(mujoco.__version__)'], { stdio: ['ignore', 'pipe', 'ignore'] })
    let said = ''
    p.stdout.on('data', (d) => (said += d))
    p.on('error', () => done(null))
    p.on('close', (code) => done(code ? null : said.trim()))
  })

export class Lab {
  /** @param flat  a plan after expand(). The scene is the one `tools/export.mjs --format mujoco` writes, to the last byte. */
  static async open(flat, spec, python) {
    const lab = new Lab(),
      dir = (lab.dir = await fs.mkdtemp(path.join(os.tmpdir(), 'flatbot-'))),
      { data } = FORMATS.find((f) => f.id === 'mujoco')
        .files(flat, spec)
        .find((f) => f.path === 'flat.xml')
    await fs.writeFile(path.join(dir, 'flat.xml'), data)
    lab.python = spawn(python, [BODY, path.join(dir, 'flat.xml')], {
      stdio: ['pipe', 'pipe', 'inherit']
    })
    lab.ended = new Promise((done) => lab.python.on('close', done))
    lab.lines = readline.createInterface({ input: lab.python.stdout })[Symbol.asyncIterator]()
    return lab
  }

  /** One line there, one line back. */
  async ask(message) {
    this.python.stdin.write(JSON.stringify(message) + '\n')
    const { value, done } = await this.lines.next()
    if (done) throw new Error('MuJoCo has stopped. What it said is above')
    return JSON.parse(value)
  }

  async close() {
    this.python.stdin.end()
    await this.ended
    await fs.rm(this.dir, { recursive: true, force: true })
  }
}

/**
 * A whole mission with the body in MuJoCo and the brain here.
 * @param options  for Mission in bridge/far.js
 * @param locate   'perfect': the brain is told where it really is. 'scan' or 'wheels': it has to find that out by itself
 * @returns { job, robot, path }: the mission and its brain at the end, and everywhere the body has really been, in the plan's axes
 */
export async function drive(lab, options, { minutes = 90, locate = 'perfect' } = {}) {
  const job = new Mission({ sense: 'ideal', ...options, locate }),
    path = []
  let state = await lab.ask({ look: 0 })
  while (true) {
    path.push([state.pose[0], -state.pose[1]])
    if (locate !== 'perfect') [state.truth, state.pose] = [state.pose]
    const order = job.hear(state),
      { robot } = job
    if (job.done || robot.time >= minutes * 60) return { job, robot, path }
    // flatbot's laser goes round once in four ticks, and its brain expects the news just before the fourth.
    if ((robot.tick + 1) % SCAN_EVERY === 0) order.look = robot.rnd() * RAY
    state = await lab.ask(order)
  }
}
