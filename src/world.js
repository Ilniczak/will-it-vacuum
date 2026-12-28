// The flat as it really is, which the robot never gets to see directly: what the laser hits, and where the body touches something.
// Plan coordinates are metres, x to the right, y down the page. The 3D view maps them to x and z.
import { bodiesOf, dockOf, exits, ground, shapesOf } from './clearance.js'
import { distance, nearest } from './grid.js'
import { compile } from './plan/compile.js'
import { expand, label, roomAt } from './plan/plan.js'
import { solids } from './plan/solids.js'
import { ROBOT } from './spec.js'

export { MARGIN } from './clearance.js'
export { ROBOT }

/** The flat as exact shapes. Slower than GridWorld and used to check it. */
export class World {
  constructor(plan, spec = ROBOT) {
    const flat = expand(plan),
      [x0, y0, x1, y1] = flat.bounds
    this.spec = spec
    this.dock = flat.dock
    this.rooms = flat.rooms.map((r) => ({ ...r, name: { en: label(r.name, 'en'), pl: label(r.name, 'pl') } }))
    this.bounds = [x0 - 0.3, y0 - 0.3, x1 + 0.3, y1 + 0.3]
    const { polys, circles } = solids(flat, spec.height),
      s = []
    if (this.dock) {
      const { at, size, heading } = this.dock,
        a = ((heading + 90) * Math.PI) / 180,
        c = Math.cos(a),
        n = Math.sin(a),
        [w, d] = size
      const corner = (u, v) => [at[0] + u * c - v * n, at[1] + u * n + v * c]
      polys.push([corner(-w / 2, -d / 2), corner(w / 2, -d / 2), corner(w / 2, d / 2), corner(-w / 2, d / 2)])
    }
    this.circles = circles
    for (const p of polys)
      for (let i = 0; i < p.length; i++) {
        const a = p[i],
          b = p[(i + 1) % p.length]
        s.push(a[0], a[1], b[0] - a[0], b[1] - a[1])
      }
    this.seg = Float64Array.from(s)
    this.polys = polys
  }

  /** Distance to the first surface along a ray, or `max` if nothing is hit. */
  ray(x, y, angle, max) {
    const dx = Math.cos(angle),
      dy = Math.sin(angle),
      S = this.seg
    let best = max
    for (let i = 0; i < S.length; i += 4) {
      const ex = S[i + 2],
        ey = S[i + 3],
        den = dx * ey - dy * ex
      if (den > -1e-12 && den < 1e-12) continue
      const wx = S[i] - x,
        wy = S[i + 1] - y,
        t = (wx * ey - wy * ex) / den
      if (t <= 0 || t >= best) continue
      const u = (wx * dy - wy * dx) / den
      if (u >= 0 && u <= 1) best = t
    }
    for (const [cx, cy, r] of this.circles) {
      const wx = cx - x,
        wy = cy - y,
        b = wx * dx + wy * dy
      if (b <= 0) continue
      const h = r * r - (wx * wx + wy * wy - b * b)
      if (h <= 0) continue
      const t = b - Math.sqrt(h)
      if (t > 0 && t < best) best = t
    }
    return best
  }

  /** Signed-ish clearance from a point to the nearest solid; 0 inside one. */
  clearance(x, y) {
    let best = Infinity
    for (const p of this.polys) {
      let inside = true
      for (let i = 0; i < p.length; i++) {
        const a = p[i],
          b = p[(i + 1) % p.length],
          ex = b[0] - a[0],
          ey = b[1] - a[1],
          wx = x - a[0],
          wy = y - a[1]
        if (ex * wy - ey * wx < 0) inside = false
        const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey))),
          d = Math.hypot(wx - ex * t, wy - ey * t)
        if (d < best) best = d
      }
      if (inside) return 0
    }
    for (const [cx, cy, r] of this.circles) best = Math.min(best, Math.max(0, Math.hypot(x - cx, y - cy) - r))
    return best
  }

  roomAt(x, y) {
    return roomAt(this.rooms, x, y)
  }
}

/** Undo the run-length packing of a grid. */
export function unpack(rle, a) {
  let i = 0
  for (let k = 0; k < rle.length; k += 2) {
    a.fill(rle[k], i, i + rle[k + 1])
    i += rle[k + 1]
  }
  return a
}

/** The flat as a grid of 2 cm squares, from a plan (see worldFrom) or from a sliced 3D model (see docs/your-own-3d-model.md). */
export class GridWorld {
  constructor({ cell, x0, y0, nx, ny, rooms, solid, roomOf, shapes = null }, dock, spec = ROBOT) {
    const read = (a, Kind) => (Array.isArray(a) ? unpack(a, new Kind(nx * ny)) : Kind.from(a))
    Object.assign(this, { cell, x0, y0, nx, ny, n: nx * ny, rooms, dock, spec, shapes })
    this.bounds = [x0, y0, x0 + nx * cell, y0 + ny * cell]
    this.solid = read(solid, Uint8Array)
    this.room = read(roomOf, Int8Array)
    const a = (dock.heading * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a),
      [w, d] = dock.size
    for (let u = -w / 2; u <= w / 2; u += cell / 2)
      for (let v = -d / 2; v <= d / 2; v += cell / 2) {
        const at = this._c(dock.at[0] + v * c - u * s, dock.at[1] + v * s + u * c)
        if (at >= 0) this.solid[at] = 1
      }
    this.near = nearest(this, this.solid).slice() // the nearest taken square of every square
    this.gap = distance(this, this.solid, cell) // and how far it is, in metres
    // How many squares a ray may skip from anywhere in a square; 1 is only the next one, 0 a taken one. A small table is a fast one.
    this.leap = Uint8Array.from(this.gap, (d) => (d ? Math.max(1, Math.min(255, Math.floor(d / cell - 1.415))) : 0))
  }

  _c(x, y) {
    const i = Math.floor((x - this.x0) / this.cell),
      j = Math.floor((y - this.y0) / this.cell)
    return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? -1 : j * this.nx + i
  }
  roomAt(x, y) {
    const c = this._c(x, y)
    return c < 0 ? -1 : this.room[c]
  }

  /**
   * Every square where the middle of the robot can get to, with a little room to steer: 1 or 0. Not to be written to, for whoever asks
   * again gets the same one. The widths of the gaps come from the shapes themselves, so this and fit() always say the same.
   * @param x, y  where it stands in its dock
   */
  reach(x, y) {
    const start = this._c(x, y)
    if (!(start >= 0) || this.solid[start]) return new Uint8Array(this.n)
    if (this._ground?.x === x && this._ground.y === y) return this._ground.reach
    const list = this.shapes ? [...shapesOf(this.shapes, 'wall'), dockOf(this.dock)] : bodiesOf(this),
      reach = ground(this, list, exits(this, list, this.dock, { x, y }), 2 * this.spec.radius)
    reach[start] = 1
    this._ground = { x, y, reach }
    return reach
  }

  // Sphere tracing on the distance field: long steps in open space, and from square to square near a surface.
  ray(x, y, angle, max) {
    const { cell, nx, ny, leap } = this,
      dx = Math.cos(angle),
      dy = Math.sin(angle),
      ax = 1 / Math.max(1e-9, Math.abs(dx)),
      ay = 1 / Math.max(1e-9, Math.abs(dy)),
      px = (x - this.x0) / cell,
      py = (y - this.y0) / cell,
      end = max / cell
    for (let t = 0; t < end;) {
      const u = px + dx * t,
        v = py + dy * t
      if (u < 0 || v < 0 || u >= nx || v >= ny) return max
      const i = u | 0,
        j = v | 0,
        far = leap[j * nx + i]
      if (far > 1) t += far
      else if (far === 0) return t * cell
      else t += Math.min((dx > 0 ? i + 1 - u : u - i) * ax, (dy > 0 ? j + 1 - v : v - j) * ay) + 1e-6
    }
    return max
  }

  /** From a point to the nearest thing, exactly: whatever the laser sees is where the body touches it. 0 inside something. */
  clearance(x, y) {
    const { cell, nx, ny, x0, y0, near } = this,
      u = (x - x0) / cell,
      v = (y - y0) / cell,
      i = Math.floor(u),
      j = Math.floor(v)
    if (i < 1 || j < 1 || i >= nx - 1 || j >= ny - 1) return 0
    let best = Infinity,
      last = -1
    for (let q = -1; q <= 1; q++)
      for (let p = -1; p <= 1; p++) {
        const m = near[(j + q) * nx + i + p]
        if (m === last || m < 0) continue
        last = m
        const a = m % nx,
          dx = Math.max(0, a - u, u - a - 1),
          b = (m - a) / nx,
          dy = Math.max(0, b - v, v - b - 1),
          d = dx * dx + dy * dy
        if (d < best) best = d
      }
    return Math.sqrt(best) * cell
  }
}

/** From a drawing straight to a world. Throws when there is no place where the robot's dock could stand. */
export function worldFrom(plan, spec = ROBOT) {
  const { flat, world, dock } = compile(plan, spec)
  if (!dock)
    throw new Error('No room for the dock: the robot needs a free stretch of wall and some floor in front of it')
  return Object.assign(new GridWorld(world, dock, spec), { flat })
}
