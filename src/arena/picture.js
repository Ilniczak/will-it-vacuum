// One robot's race seen from above: the flat as a paper plan, and the floor lighting up wherever the brush has been. Colour is always the
// truth. If the robot has to find out where it is, a thin white line and a white ring show where it believes it has been and is.
import { footprint, outline, place } from '../plan/furniture.js'
import { wallPieces } from '../plan/walls.js'
import { NOTE, OWN } from './runner.js'

const INK = '#eef4ee',
  FLOOR = '#0a271f',
  APART = 0.01, // metres between the truth and the belief from which there are two robots to be seen
  RATIO = () => Math.min(devicePixelRatio || 1, 2)
const alpha = (hex, a) =>
  `rgb(${parseInt(hex.slice(1, 3), 16)} ${parseInt(hex.slice(3, 5), 16)} ${parseInt(hex.slice(5), 16)} / ${a})`

const sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })

// A few strokes that tell one box from another, in shares of its width and depth: [x0, y0, x1, y1] is a rounded rectangle.
const MARKS = {
  bed: [
    [-0.42, -0.44, -0.04, -0.24],
    [0.04, -0.44, 0.42, -0.24]
  ],
  sofa: [
    [-0.42, -0.22, 0, 0.44],
    [0, -0.22, 0.42, 0.44]
  ],
  loveseat: [
    [-0.4, -0.22, 0, 0.44],
    [0, -0.22, 0.4, 0.44]
  ],
  armchair: [[-0.32, -0.25, 0.32, 0.42]],
  bathtub: [[-0.45, -0.38, 0.45, 0.38]],
  shower: [[-0.42, -0.42, 0.42, 0.42]],
  washbasin: [[-0.32, -0.26, 0.32, 0.36]],
  toilet: [[-0.36, -0.12, 0.36, 0.44]],
  counter: [[-0.38, -0.28, -0.12, 0.3]],
  washer: [[-0.3, -0.24, 0.3, 0.36]]
}

/** The plan itself, painted once and shared by all the pictures. */
export class Paper {
  constructor(flat, dock, spec) {
    Object.assign(this, { flat, dock, spec, w: 0, h: 0 })
  }

  /** Paint for pictures of this many pixels. */
  fit(w, h) {
    if (w === this.w && h === this.h) return
    const [x0, y0, x1, y1] = this.flat.bounds,
      pad = 0.08,
      k = Math.min(w / (x1 - x0 + 2 * pad), h / (y1 - y0 + 2 * pad))
    Object.assign(this, { w, h, k, ox: (w - (x1 + x0) * k) / 2, oy: (h - (y1 + y0) * k) / 2 })
    this.floor = this._layer((c) => this._drawFloor(c))
    this.top = this._layer((c) => this._drawThings(c))
  }

  /** Let a canvas be drawn on in metres. */
  scale(c) {
    c.setTransform(this.k, 0, 0, this.k, this.ox, this.oy)
  }

  _layer(draw) {
    const s = sheet(this.w, this.h),
      c = s.getContext('2d')
    this.scale(c)
    draw(c)
    return s
  }

  _drawFloor(c) {
    c.fillStyle = FLOOR
    for (const { rects } of this.flat.rooms) for (const [a, b, d, e] of rects) c.fillRect(a, b, d - a, e - b)
    c.lineWidth = 1 / this.k
    c.strokeStyle = alpha(INK, 0.14)
    for (const f of this.flat.furniture.filter((f) => f.low === 'flat')) this._shape(c, outline(f)).stroke()
  }

  _drawThings(c) {
    const { flat, dock, spec, k } = this,
      px = RATIO() / k
    c.lineJoin = 'round'
    for (const f of flat.furniture) {
      if (f.low === 'flat') continue
      const { polys, circles } = footprint(f, spec.height),
        over = !polys.length && f.low !== 'round' // the robot drives underneath, so the trail has to show through
      c.fillStyle = over ? 'rgb(47 117 96 / .28)' : '#24604f'
      c.strokeStyle = over ? 'rgb(180 208 195 / .5)' : 'rgb(180 208 195 / .6)'
      c.lineWidth = px
      if (f.low === 'round') this._dots(c, circles).stroke()
      else {
        c.setLineDash(over ? [4 * px, 3 * px] : [])
        this._shape(c, outline(f)).fill()
        c.stroke()
        c.setLineDash([])
        c.strokeStyle = 'rgb(180 208 195 / .28)'
        for (const m of MARKS[f.type] || []) this._mark(c, f, m)
        c.fillStyle = 'rgb(238 244 238 / .75)'
        if (over) this._dots(c, circles)
      }
    }
    const { walls, glass, doors } = wallPieces(flat)
    c.fillStyle = '#7fb3a4'
    for (const p of glass) this._box(c, p, 0.07)
    c.fillStyle = INK
    for (const p of [...walls].filter((p) => p.y0 < 1.2)) this._box(c, p, p.y1 < 1.2 ? Math.min(p.t, 0.07) : p.t)
    c.fillStyle = '#7d9a8f'
    for (const p of doors.filter((d) => d.kind === 'entry')) this._box(c, p, 0.08)
    const a = ((dock.heading + 90) * Math.PI) / 180,
      [w, d] = dock.size
    c.save()
    c.translate(...dock.at)
    c.rotate(a)
    c.fillStyle = INK
    c.fillRect(-w / 2, -d / 2, w, d)
    c.restore()
  }

  _shape(c, points) {
    c.beginPath()
    points.forEach(([x, y]) => c.lineTo(x, y))
    c.closePath()
    return c
  }
  _dots(c, circles) {
    c.beginPath()
    for (const [x, y, r] of circles) {
      c.moveTo(x + r, y)
      c.arc(x, y, r, 0, 7)
    }
    c.fill()
    return c
  }
  _mark(c, f, [a, b, d, e]) {
    const [w, h] = f.size
    c.save()
    c.translate(...place(f, [0, 0]))
    c.rotate((f.rot * Math.PI) / 180)
    c.beginPath()
    c.roundRect(a * w, b * h, (d - a) * w, (e - b) * h, 0.06)
    c.stroke()
    c.restore()
  }
  _box(c, p, t) {
    c.save()
    c.translate(p.x, p.y)
    c.rotate(p.angle)
    c.fillRect(-p.len / 2, -t / 2, p.len, t)
    c.restore()
  }
}

export class Picture {
  constructor(canvas, color, calm) {
    this.canvas = canvas
    this.color = color
    this.calm = calm // no glow, no sparks: for people who asked for less motion
    this.sparks = []
    this.drawn = 0
  }

  /** @param lost  this robot has to find out where it is */
  put(paper, lost = false) {
    this.paper = paper
    this.lost = lost
    this.canvas.width = 0
    this.wipe()
  }

  wipe() {
    this.drawn = 0
    this.sparks = []
    for (const s of [this.wash, this.track]) s?.getContext('2d').clearRect(-1e4, -1e4, 2e4, 2e4)
  }

  // Follows the size it has on the page. A new size means drawing the whole trail again, which the notes make easy.
  _fit() {
    const { canvas, paper } = this,
      w = Math.round(canvas.clientWidth * RATIO()),
      h = Math.round(canvas.clientHeight * RATIO())
    if (!w || !h) return false
    paper.fit(w, h)
    if (canvas.width === w && canvas.height === h) return true
    canvas.width = w
    canvas.height = h
    this.wash = sheet(w, h)
    this.track = sheet(w, h)
    this.halo = null
    for (const s of [this.wash, this.track]) {
      const c = s.getContext('2d')
      paper.scale(c)
      c.lineCap = c.lineJoin = 'round'
      c.strokeStyle = s === this.track && this.lost ? INK : this.color
    }
    this.wash.getContext('2d').lineWidth = paper.spec.brush * 2
    this.track.getContext('2d').lineWidth = this.lost ? RATIO() / paper.k : Math.max(0.03, (1.1 * RATIO()) / paper.k)
    this.drawn = 0
    return true
  }

  // Everything between the last picture and this one goes onto two sheets: where the brush was, and the line it took or thinks it took.
  _extend(entry, upTo) {
    if (upTo < this.drawn) this.wipe()
    if (upTo === this.drawn && this.drawn) return
    const N = entry.notes
    for (const s of [this.wash, this.track]) {
      const c = s.getContext('2d'),
        o = s === this.track && this.lost ? OWN : 0
      c.beginPath()
      c.moveTo(N[this.drawn * NOTE + o], N[this.drawn * NOTE + o + 1])
      for (let i = this.drawn; i <= upTo; i++) c.lineTo(N[i * NOTE + o], N[i * NOTE + o + 1])
      c.stroke()
    }
    if (!this.calm)
      for (let i = Math.max(this.drawn, upTo - 40, 1); i <= upTo; i++)
        if (N[i * NOTE + 5] > N[i * NOTE - NOTE + 5]) {
          const r = this.paper.spec.radius,
            th = N[i * NOTE - NOTE + 2],
            x = N[i * NOTE] + Math.cos(th) * r,
            y = N[i * NOTE + 1] + Math.sin(th) * r
          if (this.sparks.every((s) => s[2] > 0.5 || Math.hypot(s[0] - x, s[1] - y) > 0.2)) this.sparks.push([x, y, 0])
        }
    this.drawn = upTo
  }

  /** @param tail seconds of race the glowing tail is long; `dt` seconds since the last picture */
  draw(entry, t, tail, dt) {
    if (!this.paper || !this._fit()) return
    const { canvas, paper, color } = this,
      c = canvas.getContext('2d'),
      now = entry?.at(t),
      k = paper.k
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.globalCompositeOperation = 'source-over'
    c.clearRect(0, 0, canvas.width, canvas.height)
    c.drawImage(paper.floor, 0, 0)
    if (now) {
      const i = entry.index(t)
      this._extend(entry, i)
      c.globalAlpha = 0.4
      c.drawImage(this.wash, 0, 0)
      if (!this.lost) this._line(c)
      c.globalAlpha = 1
      if (!this.calm && !entry.end(t)) this._tail(c, entry, i, now, tail)
    }
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.drawImage(paper.top, 0, 0)
    if (!now) return
    if (this.lost) this._line(c) // over the walls: a robot that has lost its way believes it drives through them
    paper.scale(c)
    this._sparks(c, dt)
    const r = Math.max(paper.spec.radius, (4.5 * RATIO()) / k)
    if (!this.calm && !entry.end(t)) {
      c.globalCompositeOperation = 'lighter'
      c.drawImage((this.halo ||= glow(color)), now.x - r * 3.4, now.y - r * 3.4, r * 6.8, r * 6.8)
      c.globalCompositeOperation = 'source-over'
    }
    c.beginPath()
    c.arc(now.x, now.y, r, 0, 7)
    c.fillStyle = color
    c.fill()
    c.lineWidth = (1.5 * RATIO()) / k
    c.strokeStyle = FLOOR
    c.stroke()
    this._nose(c, now, r)
    if (!this.lost || now.own.off < APART) return
    c.strokeStyle = INK
    c.beginPath()
    c.arc(now.own.x, now.own.y, r, 0, 7)
    c.stroke()
    this._nose(c, now.own, r)
  }

  _line(c) {
    c.globalAlpha = 0.6
    c.drawImage(this.track, 0, 0)
    c.globalAlpha = 1
  }

  _nose(c, { x, y, th }, r) {
    c.beginPath()
    c.moveTo(x + Math.cos(th) * r * 0.15, y + Math.sin(th) * r * 0.15)
    c.lineTo(x + Math.cos(th) * r * 0.8, y + Math.sin(th) * r * 0.8)
    c.stroke()
  }

  // The last stretch of the way glows, brightest at the robot.
  _tail(c, entry, i, now, tail) {
    const N = entry.notes,
      PARTS = 14,
      step = Math.max(1, Math.round((tail * 10) / PARTS))
    this.paper.scale(c)
    c.globalCompositeOperation = 'lighter'
    c.lineCap = 'butt'
    c.lineJoin = 'round'
    c.strokeStyle = this.color
    for (let p = 0; p < PARTS && i - p * step > 0; p++) {
      const to = i - p * step,
        from = Math.max(0, to - step)
      c.globalAlpha = 0.5 * (1 - p / PARTS) ** 2
      c.lineWidth = this.paper.spec.brush * 2 * (1 - (0.5 * p) / PARTS)
      c.beginPath()
      if (!p) c.moveTo(now.x, now.y)
      for (let q = to; q >= from; q--) c.lineTo(N[q * NOTE], N[q * NOTE + 1])
      c.stroke()
    }
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'
  }

  _sparks(c, dt) {
    c.strokeStyle = INK
    c.lineWidth = (1.4 * RATIO()) / this.paper.k
    this.sparks = this.sparks.slice(-12).filter((s) => (s[2] += dt / 0.45) < 1)
    for (const [x, y, age] of this.sparks) {
      c.globalAlpha = (1 - age) * 0.8
      c.beginPath()
      c.arc(x, y, 0.08 + age * 0.32, 0, 7)
      c.stroke()
    }
    c.globalAlpha = 1
  }
}

function glow(color) {
  const s = sheet(96, 96),
    c = s.getContext('2d'),
    g = c.createRadialGradient(48, 48, 6, 48, 48, 48)
  g.addColorStop(0, alpha(color, 0.75))
  g.addColorStop(0.4, alpha(color, 0.22))
  g.addColorStop(1, alpha(color, 0))
  c.fillStyle = g
  c.fillRect(0, 0, 96, 96)
  return s
}
