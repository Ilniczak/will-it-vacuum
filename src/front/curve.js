// How the cleaned part of the floor grew over time: one line, filling its frame from left to right.
const W = 100,
  H = 100

export class Curve {
  /** @param box an element with an <svg> holding .line and .dot, and an <output> for the value under the pointer */
  constructor(box, say) {
    this.box = box
    this.line = box.querySelector('.line')
    this.dot = box.querySelector('.dot')
    this.out = box.querySelector('output')
    this.say = say
    this.reset(1)
    box.addEventListener('pointermove', (e) => {
      const b = box.getBoundingClientRect()
      this.look = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width))
      this._read()
    })
    box.addEventListener('pointerleave', () => {
      this.look = null
      this._read()
    })
  }

  /** @param expected how long the job will probably take, in seconds: the line then moves through a frame that stands still */
  reset(expected) {
    this.expected = expected
    this.points = [[0, 0]]
    this.look = null
    this._draw()
  }

  add(time, part, last = false) {
    const [t] = this.points.at(-1)
    if (time - t < this.expected / 150 && !last) return
    this.points.push([time, part])
    this._draw()
  }

  _draw() {
    const span = (this.span = Math.max(this.expected, this.points.at(-1)[0])),
      p = this.points.map(([t, v]) => [(t / span) * W, (1 - v) * H]),
      [x, y] = p.at(-1)
    this.line.setAttribute('d', 'M' + p.map((q) => q.map((v) => v.toFixed(2)).join(' ')).join('L'))
    this.dot.style.left = x + '%'
    this.dot.style.top = y + '%'
    this._read()
  }

  _read() {
    const t = this.look === null ? -1 : this.look * this.span,
      hit = t >= 0 && this.points.findLast(([q]) => q <= t)
    this.box.classList.toggle('read', !!hit)
    if (!hit) return
    this.box.style.setProperty('--x', this.look)
    this.out.textContent = this.say(...hit)
  }
}
