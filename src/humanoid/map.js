// The robot's map in the panel: rooms and furniture, what it sees, the things it knows about, and its way.
const WALL = 1.6, // metres: higher than that it is drawn as a wall
  THING = 0.12,
  INK = { wall: [238, 244, 238, 255], thing: [92, 148, 124, 255], floor: [38, 98, 80, 255] },
  SIDES = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [0.14 * Math.cos((k * Math.PI) / 4), 0.14 * Math.sin((k * Math.PI) / 4)])

export class HomeMap {
  /** @param inside (x, y) => is this point in one of the rooms */
  constructor(canvas, home, bounds, inside) {
    this.canvas = canvas
    this.home = home
    this.bounds = bounds
    this.sheet = document.createElement('canvas')
    const { nx, ny, high, step } = home,
      x = this.sheet.getContext('2d')
    this.sheet.width = nx
    this.sheet.height = ny
    const img = x.createImageData(nx, ny)
    const near = (x, y) => SIDES.some(([a, b]) => inside(x + a, y + b)) // outer walls are as thick as they are, not as the world
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const c = j * nx + i,
          h = high[c] * step,
          px = home.x0 + (i + 0.5) * home.cell,
          py = home.y0 + (j + 0.5) * home.cell,
          ink = !near(px, py) ? null : h > WALL ? INK.wall : h > THING ? INK.thing : inside(px, py) ? INK.floor : null
        if (ink) img.data.set(ink, c * 4)
      }
    x.putImageData(img, 0, 0)
  }

  /** Metres under a point of the canvas. */
  at(px, py) {
    const [x0, y0, k] = this.view
    return [x0 + px / k, y0 + py / k]
  }

  draw(bot, sight) {
    const { canvas: c, home } = this,
      w = c.clientWidth,
      d = Math.min(devicePixelRatio, 2),
      [x0, y0, x1, y1] = this.bounds,
      k = w / (x1 - x0),
      h = Math.round((y1 - y0) * k)
    if (!w) return
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
      c.width = Math.round(w * d)
      c.height = Math.round(h * d)
      c.style.height = h + 'px'
    }
    this.view = [x0, y0, k]
    const x = c.getContext('2d'),
      X = (v) => (v - x0) * k,
      Y = (v) => (v - y0) * k
    x.setTransform(d, 0, 0, d, 0, 0)
    x.clearRect(0, 0, w, h)
    x.drawImage(this.sheet, X(home.x0), Y(home.y0), home.nx * home.cell * k, home.ny * home.cell * k)
    if (sight) {
      x.beginPath()
      for (const [a, b] of sight) x.lineTo(X(a), Y(b))
      x.closePath()
      x.fillStyle = 'rgb(255 125 51 / .28)'
      x.fill()
    }
    if (bot.path.length) {
      x.beginPath()
      x.moveTo(X(bot.x), Y(bot.y))
      for (const [a, b] of bot.path) x.lineTo(X(a), Y(b))
      x.strokeStyle = '#eef4ee'
      x.lineWidth = 1
      x.stroke()
    }
    x.fillStyle = '#ff7d33'
    for (const q of Object.values(bot.belief)) {
      if (!q) continue
      const s = home.slots[q]
      x.beginPath()
      x.arc(X(s.x), Y(s.y), 2.8, 0, 7)
      x.fill()
    }
    x.save()
    x.translate(X(bot.x), Y(bot.y))
    x.rotate(bot.th)
    x.beginPath()
    x.moveTo(7.5, 0)
    x.lineTo(-4.5, 5)
    x.lineTo(-4.5, -5)
    x.closePath()
    x.fillStyle = '#eef4ee'
    x.fill()
    x.lineWidth = 1.5
    x.strokeStyle = '#0a271f'
    x.stroke()
    x.restore()
  }
}
