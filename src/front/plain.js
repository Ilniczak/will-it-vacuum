// The big picture for a browser without WebGL: the robot's own map, drawn large. It answers to the same calls as the 3D view.
export class Plain {
  constructor(canvas, map, inset) {
    Object.assign(this, { canvas, map, inset, view: 'whole', cover: 'first' })
  }

  async load(world) {
    this.world = world
    this.bounds = world.bounds
  }
  refit() {}
  draw() {
    this.back = this.map.draw(this.canvas, this.bounds, this.inset(this.cover))
    if (!this.back || !(this.shade || this.reasons)) return
    // map.draw() knows the way from pixels to metres; this is the way back.
    const [ax, ay] = this.back(0, 0),
      k = 1 / (this.back(1, 0)[0] - ax),
      x = this.canvas.getContext('2d')
    if (this.reasons) {
      const { x0, y0, nx, ny, cell } = this.world
      x.drawImage(this.reasons, (x0 - ax) * k, (y0 - ay) * k, nx * cell * k, ny * cell * k)
    }
    if (!this.shade) return
    x.beginPath()
    for (const [px, py] of this.shade) x.lineTo((px - ax) * k, (py - ay) * k)
    x.closePath()
    x.fillStyle = 'rgb(238 244 238 / .55)'
    x.fill()
  }
  /** The floor that stayed dirty in the colours of its reasons, see causes.js, or null. */
  explain(picture) {
    this.reasons = null
    if (!picture) return
    const { data, nx, ny } = picture,
      c = (this.reasons = document.createElement('canvas'))
    c.width = nx
    c.height = ny
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data), nx, ny), 0, 0)
  }
  /** Where a piece of furniture would stand, as an outline, or null. */
  ghost(outline) {
    this.shade = outline
  }
  pick(clientX, clientY) {
    const b = this.canvas.getBoundingClientRect()
    return this.back?.(clientX - b.left, clientY - b.top)
  }
  widen(cover = 'later') {
    this.cover = cover
  }
  async snapshot(w, h) {
    const c = document.createElement('canvas'),
      x = c.getContext('2d'),
      { width, height } = this.canvas,
      k = Math.min(w / width, h / height)
    c.width = w
    c.height = h
    x.fillStyle = '#1d5746'
    x.fillRect(0, 0, w, h)
    x.drawImage(this.canvas, (w - width * k) / 2, (h - height * k) / 2, width * k, height * k)
    return new Promise((done) => c.toBlob(done, 'image/png'))
  }

  // Nothing of this exists on paper.
  placeDock() {}
  drive() {}
  believe() {}
  setScan() {}
  setRoute() {}
  setFlag() {}
  setBlocked() {}
  aim() {}
  setView() {}
  mark() {}
  open() {}
  wipe() {}
  turn() {}
  resize() {}
}
