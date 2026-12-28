// The robot's own map: what it has seen, what it has cleaned, where it is and where it is going.
import { CELL } from '../grid.js'

const INK = {
  0: [10, 39, 31, 0], // never seen
  1: [38, 98, 80, 255], // floor
  2: [238, 244, 238, 255], // something in the way
  4: [140, 189, 166, 255], // cleaned
  5: [140, 189, 166, 255]
}

export class RobotMap {
  constructor() {
    this.sheet = document.createElement('canvas')
    this.reset(null)
  }

  /** @param grid { nx, ny, x0, y0 } of the robot's map, or null while there is none */
  reset(grid) {
    this.grid = grid
    this.pose = this.scan = null
    this.cells = null // the newest squares, until they have been drawn
    this.route = []
    this.sheet.width = grid?.nx || 1
    this.sheet.height = grid?.ny || 1
  }

  _learn(cells) {
    const x = this.sheet.getContext('2d'),
      img = x.createImageData(this.grid.nx, this.grid.ny)
    for (let c = 0; c < cells.length; c++) img.data.set(INK[cells[c]] || INK[0], c * 4)
    x.putImageData(img, 0, 0)
  }

  /** Draws into a canvas as wide as the page made it, showing `bounds`. Returns how to get from pixels back to metres. */
  draw(canvas, [x0, y0, x1, y1], inset = { left: 0, right: 0, top: 0, bottom: 0 }) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      d = Math.min(devicePixelRatio, 2)
    if (!w || !h) return null
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
      canvas.width = Math.round(w * d)
      canvas.height = Math.round(h * d)
    }
    const free = [w - inset.left - inset.right, h - inset.top - inset.bottom],
      k = Math.min(free[0] / (x1 - x0), free[1] / (y1 - y0)),
      left = inset.left + (free[0] - (x1 - x0) * k) / 2,
      top = inset.top + (free[1] - (y1 - y0) * k) / 2,
      X = (v) => left + (v - x0) * k,
      Y = (v) => top + (v - y0) * k,
      x = canvas.getContext('2d'),
      { grid, pose, scan, route } = this
    x.setTransform(d, 0, 0, d, 0, 0)
    x.clearRect(0, 0, w, h)
    const back = (px, py) => [x0 + (px - left) / k, y0 + (py - top) / k]
    if (!grid) return back
    if (this.cells) this._learn(this.cells)
    this.cells = null
    x.drawImage(this.sheet, X(grid.x0), Y(grid.y0), grid.nx * CELL * k, grid.ny * CELL * k)
    if (scan) {
      x.beginPath()
      for (let i = 0; i < scan.r.length; i++) {
        const a = scan.a + (i / scan.r.length) * 2 * Math.PI,
          r = scan.r[i] < 0 ? 6 : scan.r[i]
        x.lineTo(X(scan.x + Math.cos(a) * r), Y(scan.y + Math.sin(a) * r))
      }
      x.closePath()
      x.fillStyle = 'rgb(255 125 51 / .22)'
      x.fill()
    }
    if (!pose) return back
    x.beginPath()
    x.moveTo(X(pose.x), Y(pose.y))
    for (let i = 0; i < route.length; i += 2) x.lineTo(X(route[i]), Y(route[i + 1]))
    x.strokeStyle = '#eef4ee'
    x.lineWidth = 1
    x.stroke()
    x.beginPath()
    x.arc(X(pose.x), Y(pose.y), Math.max(4.2, 0.17 * k), 0, 7)
    x.fillStyle = '#ff7d33'
    x.fill()
    x.lineWidth = 1.5
    x.strokeStyle = '#0a271f'
    x.stroke()
    return back
  }
}
