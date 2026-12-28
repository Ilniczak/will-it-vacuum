// Our own racers live here, a few to a worker, away from the picture. The one that is furthest behind always goes next.
import { racer } from '../brains/index.js'
import { Floor } from '../score.js'
import { GridWorld } from '../world.js'
import { Runner } from './runner.js'

const now = () => performance.now(),
  { port1, port2 } = new MessageChannel()
let runners = [],
  round = 0,
  until = 0,
  busy = false

function work() {
  if (!runners.length) return
  const [name, runner] = runners.reduce((a, b) => (b[1].time < a[1].time ? b : a))
  busy = runner.time < until
  if (!busy) return
  const { notes, over } = runner.advance(until, 12, now)
  postMessage({ round, id: name, notes, over: over && { ...over, error: over.error && String(over.error.message) } }, [
    notes.buffer
  ])
  port2.postMessage(0) // sooner than setTimeout, and still lets a message from the page in first
}
port1.onmessage = work

onmessage = ({ data: m }) => {
  if (m.world) {
    const world = new GridWorld(m.world, m.dock, m.spec)
    let floor
    runners = m.names.map((name) => {
      const robot = racer(world, name, m.seed, m.senses)
      return [name, new Runner(robot, (floor ??= new Floor(world, robot.home)))]
    })
    round = m.round
    until = 0
  }
  if (m.until !== undefined) until = m.until
  if (!busy) work()
}
