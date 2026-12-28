// Undo and redo. Plans are never changed in place, so remembering one costs nothing.
const DEPTH = 200

export class History {
  constructor(plan) {
    this.past = []
    this.now = plan
    this.future = []
    this.tag = null
  }

  /** Steps with the same tag in a row count as one: ten taps on an arrow key are one move. */
  put(plan, tag = null) {
    if (plan === this.now || JSON.stringify(plan) === JSON.stringify(this.now)) return false // dragged back to where it was
    if (!tag || tag !== this.tag) this.past.push(this.now)
    if (this.past.length > DEPTH) this.past.shift()
    this.tag = tag
    this.now = plan
    this.future = []
    return true
  }
  /** The next step stands on its own, whatever its tag. */
  rest() {
    this.tag = null
  }
  undo() {
    return this._step(this.past, this.future)
  }
  redo() {
    return this._step(this.future, this.past)
  }
  _step(from, to) {
    if (!from.length) return false
    to.push(this.now)
    this.now = from.pop()
    this.tag = null
    return true
  }
}
