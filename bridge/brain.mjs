// A brain at the end of a pipe: one line of JSON in, one line out. bridge/README.md has the words.
//
//   node bridge/brain.mjs
//
// The first line says who should think and what robot it has got; every other line says what that robot sees and feels.
// Nothing but answers goes to standard output. Whoever started this process should stop the wheels when it ends.
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import readline from 'node:readline'
import { pathToFileURL } from 'node:url'
import { ROBOT, robotOf } from '../src/spec.js'
import { check } from '../src/plan/plan.js'
import { worldFrom } from '../src/world.js'
import { Mission } from './far.js'
import { picture } from './picture.js'

/** From the first line to a mission: { brain, seed, robot: { radius, height, brush }, top: { v, w }, size, locate, careful, plan }. */
async function mission({ brain = 'flatbot', robot = {}, plan, ...rest }) {
  const spec = {
    ...ROBOT,
    ...robotOf((robot.radius ?? ROBOT.radius) * 200, (robot.height ?? ROBOT.height) * 100),
    ...robot
  }
  return new Mission({
    ...rest,
    brain: /\.m?js$/.test(brain) ? await import(pathToFileURL(path.resolve(brain))) : brain,
    spec,
    world: plan ? worldFrom(check(JSON.parse(await readFile(plan, 'utf8'))), spec) : null
  })
}

async function main() {
  const say = (o) => process.stdout.write(JSON.stringify(o) + '\n')
  let job = null
  for await (const line of readline.createInterface({ input: process.stdin })) {
    try {
      const m = JSON.parse(line)
      if (!job) {
        job = await mission(m)
        say({ ready: true })
        continue
      }
      const answer = job.hear(m),
        { robot } = job
      if (m.show && robot) answer.map = picture(robot)
      if (job.done) Object.assign(answer, { done: true, outcome: robot.outcome ?? null, error: robot.error?.message })
      say(answer)
    } catch (e) {
      say({ v: 0, w: 0, for: 0, done: true, error: e.message })
      console.error(e.stack)
      process.exitCode = 1
      process.stdin.destroy() // or it would wait for the next line for ever
      return
    }
  }
}

if (process.argv[1] === import.meta.filename) main()
