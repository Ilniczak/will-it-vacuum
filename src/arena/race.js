// A race: several robots in the same flat, each simulated a little ahead in some worker, and one clock that plays their notes back
// in step. Because everything is written down, starting again needs no new simulation and a late entry joins from the beginning.
import { EVERY, LIMIT, NOTE, OWN } from './runner.js'
import { STEP } from '../vacuum.js'

const GAP = EVERY * STEP, // seconds of race between two notes
  AHEAD = 0.4, // seconds of real time the workers stay ahead of the clock
  QUIET = 2.5, // seconds the visitor's brain may think without getting anywhere
  MOST = (LIMIT / GAP + 10) * NOTE // numbers in the notes of a whole race

/** Whoever writes a brain can also meddle with the code around it, so what comes out is checked before anybody draws it. */
const sane = ({ notes, over }, { count }) =>
  notes instanceof Float32Array &&
  notes.length % NOTE === 0 &&
  count * NOTE + notes.length <= MOST &&
  notes.every(Number.isFinite) &&
  (!over || (over.time >= 0 && over.time <= LIMIT + 1))
const said = ({ error, line }) => ({ error: String(error).slice(0, 300), line: Number.isInteger(line) ? line : null })

/** What is known about one robot so far. */
class Entry {
  constructor() {
    this.notes = new Float32Array(NOTE * 4096)
    this.count = 0
    this.over = null
  }
  add({ notes, over }) {
    const need = this.count * NOTE + notes.length
    if (need > this.notes.length) {
      const more = new Float32Array(need * 2)
      more.set(this.notes)
      this.notes = more
    }
    this.notes.set(notes, this.count * NOTE)
    this.count += notes.length / NOTE
    if (over) this.over = over
  }
  /** How much of the race is written down, in seconds. */
  get written() {
    return Math.max(0, this.count - 1) * GAP
  }
  /** How far the clock may go without waiting for this one. */
  get reach() {
    return this.over ? Infinity : this.written
  }
  /** Seconds it took, or null while it is still going. */
  end(t) {
    return this.over && this.over.time <= t + 1e-6 ? this.over.time : null
  }
  /** When it had cleaned this share of the floor, or null if it has not by the moment `t`. */
  when(share, t) {
    const last = this.index(t)
    for (let i = 0; i <= last; i++) if (this.notes[i * NOTE + 3] >= share) return i * GAP
    return null
  }
  /** The last note before a moment, counted from 0. */
  index(t) {
    return Math.max(0, Math.min(this.count - 1, Math.floor(t / GAP + 1e-6)))
  }
  /**
   * Where it was and what it had done by then, or null before the first news of it. `own` is the same as the robot believed it, and `off`
   * how many metres it was wrong about its place.
   */
  at(t) {
    if (!this.count) return null
    const N = this.notes,
      i = this.index(t),
      a = i * NOTE,
      b = Math.min(this.count - 1, i + 1) * NOTE,
      f = Math.max(0, Math.min(1, t / GAP - i)),
      place = (k) => {
        const turn = N[b + k + 2] - N[a + k + 2]
        return {
          x: N[a + k] + (N[b + k] - N[a + k]) * f,
          y: N[a + k + 1] + (N[b + k + 1] - N[a + k + 1]) * f,
          th: N[a + k + 2] + Math.atan2(Math.sin(turn), Math.cos(turn)) * f
        }
      },
      really = place(0),
      own = place(OWN)
    return {
      ...really,
      progress: N[a + 3],
      way: N[a + 4],
      bumps: N[a + 5],
      own: { ...own, progress: N[a + OWN + 3], off: Math.hypot(own.x - really.x, own.y - really.y) }
    }
  }
}

export class Race {
  /** @param most how many race at once, @param onBrain called when something is known about the visitor's brain: { loaded }, { error, line } in the words of the browser, or { reason, line }, a key in text.js */
  constructor(most, { onBrain, onError }) {
    this.tell = onBrain
    this.time = 0
    this.speed = 30
    this.paused = false
    this.entries = new Map()
    // As many workers as there are cores to spare, one being left for the page.
    const n = Math.max(1, Math.min(most, (navigator.hardwareConcurrency || 4) - 1))
    this.crew = Array.from({ length: n }, () => {
      const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }) => data.round === this.round && this.entries.get(data.id)?.add(data)
      worker.onerror = (e) => onError(e.message)
      return worker
    })
    this.round = 0
  }

  /**
   * Another flat, other racers, other senses or new luck: everything is simulated afresh.
   * @param flat    { world, dock, spec }
   * @param senses  { sense, locate } for all of them, see vacuum.js
   */
  start(flat, names, senses, seed) {
    this.flat = { ...flat, senses, seed }
    this.round++
    const code = this.code
    this.drop()
    this.entries = new Map(names.map((name) => [name, new Entry()]))
    this.crew.forEach((worker, k) =>
      worker.postMessage({
        ...this.flat,
        names: names.filter((_, i) => i % this.crew.length === k),
        round: this.round
      })
    )
    this.rewind()
    if (code) this.enter(code)
  }

  rewind() {
    this.time = 0
    this.asked = 0
    this.hurry = false
  }

  /** The visitor's brain joins, from the starting line. It gets a worker of its own, and never a second chance to hang the page. */
  enter(code) {
    this.drop()
    this.code = code
    const entry = new Entry(),
      start = URL.createObjectURL(
        new Blob([`import ${JSON.stringify(String(new URL('./cage.js', import.meta.url)))}`], {
          type: 'text/javascript'
        })
      ),
      worker = new Worker(start, { type: 'module' }),
      guest = (this.guest = { entry, worker, ready: false, loaded: false, quiet: 0, mark: 0 })
    worker.onmessage = ({ data: m }) => {
      if (this.guest !== guest) return // it has been sent away since
      if (m.ready && !guest.ready) {
        guest.ready = true
        URL.revokeObjectURL(start)
        worker.postMessage({ ...this.flat, code })
        worker.postMessage({ until: this.asked })
      } else if (m.loaded && !guest.loaded) {
        guest.loaded = true
        this.entries.set('yours', entry)
        this.rewind()
        this.tell({ loaded: true })
      } else if (m.broken) this._fail(said(m.broken))
      else if (!sane(m, entry)) this._fail({ reason: 'nonsense' })
      else {
        entry.add(m)
        if (m.over?.error) this._fail(said(m.over))
      }
    }
    worker.onerror = (e) => {
      e.preventDefault()
      this._fail(e.message ? said({ error: e.message }) : { reason: 'noStart' })
    }
  }

  // The guest is out: what it has done so far stays on the board.
  _fail(what) {
    const { entry, worker, loaded } = this.guest
    worker.terminate()
    this.guest = null
    if (loaded) entry.over = { why: 'failed', time: entry.written, docked: false }
    else this.code = null
    this.tell(what)
  }

  /** Take the visitor's robot out of the race. */
  drop() {
    this.guest?.worker.terminate()
    this.guest = null
    this.code = null
    this.entries.delete('yours')
  }

  /** When the last robot stops, or Infinity while that is not known yet. */
  get end() {
    let end = 0
    for (const e of this.entries.values()) end = Math.max(end, e.over ? e.over.time : Infinity)
    return end
  }
  get finished() {
    return this.entries.size > 0 && this.time >= this.end
  }

  /** Moves the clock on by a frame, but never past what the slowest simulation has reached. */
  tick(dt) {
    const g = this.guest
    if (g?.ready && !g.entry.over) {
      // Time is counted in frames, so that a page that was asleep does not blame the brain. A second of the race is a sign of life.
      const { written, reach } = g.entry
      if ((g.loaded && reach >= this.asked - GAP) || written > g.mark + 1) {
        g.mark = written
        g.quiet = 0
      } else if ((g.quiet += dt) > QUIET) this._fail({ reason: 'stuck' })
    }
    if (this.paused || !this.entries.size || (g && !g.loaded && !this.time)) return // nobody starts before the last one is there
    let reach = this.end
    for (const e of this.entries.values()) reach = Math.min(reach, e.reach)
    this.time = Math.min(reach, this.hurry ? Infinity : this.time + dt * this.speed)
    const want = this.hurry ? LIMIT : Math.min(LIMIT, this.time + this.speed * AHEAD)
    if (want > this.asked + GAP * 2 || (want === LIMIT && this.asked < LIMIT)) {
      this.asked = want
      for (const worker of this.crew) worker.postMessage({ until: want })
      this.guest?.worker.postMessage({ until: want })
    }
  }
}
