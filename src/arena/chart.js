// Floor cleaned over time, one line for each robot. The lines are named at their ends, a dot marks the moment one was done.
const NS = 'http://www.w3.org/2000/svg',
  LEFT = 38,
  RIGHT = 84,
  TOP = 20,
  BOTTOM = 24,
  LINE = 16 // pixels a label needs
const svg = (name, attributes = {}) => {
  const e = document.createElementNS(NS, name)
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v)
  return e
}

export class Chart {
  /** @param say  { name: (id) => string, percent: (share) => string, clock: (seconds) => string, minutes: string } */
  constructor(box, colors, say) {
    Object.assign(this, { box, colors, say, entries: new Map(), time: 0, span: 480, spot: null, labels: new Map() })
    this.svg = svg('svg', { 'aria-hidden': 'true' })
    this.tip = document.createElement('div')
    this.tip.className = 'tip'
    this.tip.hidden = true
    box.append(this.svg, this.tip)
    const point = (e) => {
      const r = this.svg.getBoundingClientRect()
      this.spot = Math.max(0, Math.min(1, (e.clientX - r.left - LEFT) / (r.width - LEFT - RIGHT))) * this.span
      this._readOut()
    }
    this.svg.addEventListener('pointermove', point)
    this.svg.addEventListener('pointerdown', point)
    this.svg.addEventListener('pointerleave', () => this._leave())
    box.addEventListener('blur', () => this._leave())
    box.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (!d) return
      e.preventDefault()
      this.spot = Math.max(0, Math.min(this.time, (this.spot ?? this.time) + (d * this.span) / 40))
      this._readOut()
    })
  }

  _leave() {
    this.spot = null
    this._readOut()
  }

  show(entries, time) {
    this.entries = entries
    this.time = time
    this.span = Math.max(480, time) // seconds; at least 8 minutes, then the picture grows with the race
    const w = this.box.clientWidth,
      h = this.box.clientHeight
    if (!w || !h) return
    this.w = w
    this.h = h
    this.X = (t) => LEFT + (t / this.span) * (w - LEFT - RIGHT)
    this.Y = (p) => h - BOTTOM - p * (h - TOP - BOTTOM)
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
    this.svg.replaceChildren(...this._axes(), ...this._lines(), (this.cross = svg('g')))
    this._readOut()
  }

  _axes() {
    const { X, Y, span, w } = this,
      out = []
    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      out.push(svg('line', { class: 'grid', x1: LEFT, x2: w - RIGHT, y1: Y(p), y2: Y(p) }))
      if (p % 0.5) continue
      const t = svg('text', { class: 'tick', x: LEFT - 8, y: Y(p) + 4, 'text-anchor': 'end' })
      t.textContent = this.say.percent(p)
      out.push(t)
    }
    const step = [2, 5, 10, 15, 20].find((m) => (span / 60 / m) * 46 < w - LEFT - RIGHT && span / 60 / m <= 6) || 20
    for (let m = 0; m * 60 <= span; m += step) {
      const t = svg('text', { class: 'tick', x: X(m * 60), y: this.h - 6, 'text-anchor': m ? 'middle' : 'start' })
      t.textContent = m ? m : this.say.minutes
      out.push(t)
    }
    return out
  }

  _lines() {
    const { X, Y, time, w, h } = this,
      back = [],
      front = [],
      ends = []
    for (const [id, e] of this.entries) {
      const at = e.at(time)
      if (!at) continue
      const end = e.end(time),
        last = end ?? time,
        n = Math.max(2, Math.ceil((X(last) - LEFT) / 2)),
        color = this.colors[id]
      let d = ''
      for (let k = 0; k <= n; k++) {
        const t = (last * k) / n
        d += `${k ? 'L' : 'M'}${X(t).toFixed(1)} ${Y(e.at(t).progress).toFixed(1)}`
      }
      front.push(svg('path', { d, stroke: color, class: 'line' }))
      const y = Y(at.progress)
      if (end !== null) {
        back.push(svg('line', { x1: X(end), x2: X(time), y1: y, y2: y, stroke: color, class: 'after' }))
        if (e.over.why === 'done') ends.push({ x: X(end), y, end })
      }
      front.push(svg('circle', { cx: X(last), cy: y, r: end === null ? 4 : 5, fill: color, class: 'dot' }))
      this.labels.set(id, { id, y })
    }
    const names = [...this.labels.values()].filter((l) => this.entries.has(l.id))
    // Highest first, but two that run neck and neck keep their places, or their names would dance.
    for (let i = 1; i < names.length; i++)
      for (let k = i; k && names[k].y < names[k - 1].y - 5; k--) [names[k - 1], names[k]] = [names[k], names[k - 1]]
    this.labels = new Map(names.map((l) => [l.id, l]))
    // Names that would sit on top of each other are pushed apart; a thin line then says whose they are.
    names.forEach((l, i) => (l.want = Math.max(l.y, i ? names[i - 1].want + LINE : TOP - 8)))
    for (let i = names.length - 1, room = h - BOTTOM; i >= 0; i--, room -= LINE)
      names[i].want = Math.min(names[i].want, room)
    for (const l of names) {
      const x = X(time) + 7
      if (Math.abs(l.want - l.y) > 3)
        back.push(svg('path', { d: `M${x - 2} ${l.y}L${x + 7} ${l.want}`, stroke: this.colors[l.id], class: 'lead' }))
      const t = svg('text', { class: 'name', x: x + 10, y: l.want + 4 })
      t.textContent = this.say.name(l.id)
      front.push(t)
    }
    let taken = -Infinity
    for (const { x, y, end } of ends.sort((a, b) => a.x - b.x)) {
      if (x < taken || x > w - RIGHT + 4) continue
      const t = svg('text', { class: 'mark', x, y: y - 9, 'text-anchor': 'middle' })
      t.textContent = this.say.clock(end)
      front.push(t)
      taken = x + 40
    }
    return [...back, ...front]
  }

  // A hairline under the pointer, and what every robot had done by then.
  _readOut() {
    const { cross, spot, tip } = this,
      on = spot !== null && spot <= this.time && this.entries.size > 0
    tip.hidden = !on
    cross?.replaceChildren()
    if (!on || !cross) return
    const x = this.X(spot),
      rows = [...this.entries].map(([id, e]) => [id, e.at(spot)?.progress ?? 0]).sort((a, b) => b[1] - a[1])
    cross.append(svg('line', { class: 'cross', x1: x, x2: x, y1: TOP, y2: this.h - BOTTOM }))
    const head = document.createElement('p')
    head.textContent = this.say.clock(spot)
    tip.replaceChildren(
      head,
      ...rows.map(([id, share]) => {
        cross.append(svg('circle', { cx: x, cy: this.Y(share), r: 4, fill: this.colors[id], class: 'dot' }))
        const row = document.createElement('p'),
          key = document.createElement('i'),
          value = document.createElement('b')
        key.style.background = this.colors[id]
        value.textContent = this.say.percent(share)
        row.append(key, value, this.say.name(id))
        return row
      })
    )
    const right = x > this.w / 2
    tip.style.left = right ? '' : `${x + 12}px`
    tip.style.right = right ? `${this.w - x + 12}px` : ''
  }
}
