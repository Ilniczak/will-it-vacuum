// The visitor's brain runs here, alone in its own worker: data goes in, driving comes out, nothing else.
// Four fences. The page's Content-Security-Policy, which this worker inherits, lets it load nothing from other addresses.
// Before the brain starts, everything a browser adds to the language is taken away: no fetch, no sockets, no storage, no messages.
// What belongs to the language is locked, see fence.js, and brainfile.js lets no code pass that imports anything. So a brain that has to
// find out where it is cannot look it up in the simulator. And the page stops the whole worker when it goes quiet, so an endless loop
// hurts nobody.
import { contestant } from '../brains/index.js'
import { Floor } from '../score.js'
import { GridWorld } from '../world.js'
import { LANGUAGE, fence } from './fence.js'
import { Runner } from './runner.js'

const OURS = new Set(
  (
    'Infinity NaN undefined Error AggregateError EvalError RangeError ReferenceError SyntaxError TypeError URIError globalThis console ' +
    `self ${LANGUAGE}`
  ).split(' ')
)

// What this file itself still needs afterwards.
const post = self.postMessage.bind(self),
  now = performance.now.bind(performance),
  { port1, port2 } = new MessageChannel(),
  again = port2.postMessage.bind(port2)

function strip() {
  for (let o = self; o && o !== Object.prototype; o = Object.getPrototypeOf(o))
    for (const name of Object.getOwnPropertyNames(o)) {
      if (OURS.has(name) || name === 'constructor') continue
      try {
        Object.defineProperty(o, name, { value: undefined, writable: false, configurable: false })
      } catch {
        try {
          o[name] = undefined
        } catch {
          // a few harmless ones, such as `location`, cannot be touched at all
        }
      }
    }
}

// Where in the visitor's own text it went wrong: the first line of the stack that is in their file.
const lineIn = (error, url) => {
  const at = String(error?.stack || '').split(url + ':')[1]
  return at ? parseInt(at, 10) : null
}

let runner,
  until = 0,
  busy = false,
  url

const trouble = (e) => e && { error: String(e.message || e), line: lineIn(e, url) }

function work() {
  busy = runner && runner.time < until
  if (!busy) return
  const { notes, over } = runner.advance(until, 12, now)
  post({ notes, over: over && { ...over, error: null, ...trouble(over.error) } }, [notes.buffer])
  again(0)
}
port1.onmessage = work

self.addEventListener('message', async ({ data: m }) => {
  if (m.code !== undefined) {
    const world = new GridWorld(m.world, m.dock, m.spec)
    url = URL.createObjectURL(new Blob([m.code], { type: 'text/javascript' }))
    strip()
    fence()
    try {
      const robot = contestant(world, await import(url), m.seed, m.senses)
      runner = new Runner(robot, new Floor(world, robot.home))
      post({ loaded: true })
    } catch (error) {
      post({ broken: trouble(error) })
    }
  }
  if (m.until !== undefined) until = m.until
  if (!busy) work()
})
post({ ready: true })
