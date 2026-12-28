// Cuts a model out of paper: many small surfaces glued into a few big geometries, so a whole flat costs a handful of draw calls.
// Every surface also gets its own rectangle in one light map; daylight.js fills it in.
import * as THREE from 'three'

// What a surface is made of. The shader gives wood its grain and cloth its weave, GLOW is lit from inside, and EDGE is paper that
// lies inside something else until that sinks out of the way: no daylight was ever measured there, so it gets an even one.
export const PAPER = 0,
  WOOD = 1,
  CLOTH = 2,
  GLOW = 3,
  EDGE = 4
const TEXELS = 100 // per metre of surface, when there is room for that many
// The faces of a box, in the order XxYyZz: the axis it looks along, which way, and two axes that span it so that u × v points outwards.
const FACES = [
  [0, 1, 1, 2],
  [0, -1, 2, 1],
  [1, 1, 2, 0],
  [1, -1, 0, 2],
  [2, 1, 0, 1],
  [2, -1, 1, 0]
]

/** Random numbers that are the same every time, so a flat always looks the same. */
export const dice = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** Moves and turns: x, height, z, then a lean around the x axis, a turn around the vertical, a tilt around z. */
export const pose = (x, y, z, { lean = 0, turn = 0, tilt = 0 } = {}) =>
  new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, turn, tilt, 'YXZ')).setPosition(x, y, z)

export class Kit {
  constructor() {
    this.layers = new Map()
    this.charts = []
    this.glass = { at: [], stand: [], foot: [], index: [] }
    this.things = []
    this.stand = [0, 0, 0, 0]
    this.low = 0
    this.m = new THREE.Matrix4()
    this.rnd = dice(1)
  }

  /** Following surfaces go into this geometry. If it `sinks`, it makes way when it stands between you and the robot. */
  layer(name, sinks = false) {
    if (!this.layers.has(name))
      this.layers.set(name, {
        sinks,
        pos: [],
        nor: [],
        tone: [],
        grain: [],
        uv: [],
        stand: [],
        rise: [],
        index: [],
        holes: []
      })
    this.on = this.layers.get(name)
    return this
  }

  /** Following surfaces belong to one thing at x, z that sinks down to `low`. nx, nz: which way it faces (see SINK in paper.js). */
  at(x, z, low, nx, nz) {
    this.stand = [x, z, nx, nz]
    this.low = low
    return this
  }

  /** What `draw` draws is one thing: `things` keeps where in which layer its corners are, so that it can be moved later (see flat.js). */
  thing(draw) {
    const count = () =>
        new Map([
          ...[...this.layers].map(([name, l]) => [name, l.pos.length / 3]),
          ['glass', this.glass.at.length / 3]
        ]),
      before = count()
    draw()
    this.things.push(
      [...count()].flatMap(([layer, to]) => {
        const from = before.get(layer) || 0
        return to > from ? [{ layer, from, to }] : []
      })
    )
  }

  /** Everything drawn inside `draw` is placed by this matrix first. */
  in(matrix, draw) {
    const was = this.m
    this.m = was.clone().multiply(matrix)
    draw()
    this.m = was
  }

  /**
   * A sheet over the grid us × vs (rising numbers from 0 to 1). `at(u, v)` gives a point, and its normal if it knows it; u × v is the good side.
   * @param size   [across u, along v] in metres: how much light map it deserves
   * @param round  the first and last column are the same line
   * @param foot   height of the lowest point of the thing it is part of: cut below that, nothing is left of it
   * @param rise   how much u and v grow in a metre upwards
   * @param lay    columns in the light map, when they are not simply `us`
   * @param hole   (column, row) => is this square left out
   */
  sheet(
    us,
    vs,
    at,
    [color, kind = PAPER],
    { size, round, along = 1, detail = 1, foot, rise = [0, 0], lay = us, hole }
  ) {
    const L = this.on,
      e = this.m.elements,
      base = L.pos.length / 3,
      nu = us.length,
      nv = vs.length,
      points = [],
      seat = [this.rnd() * 7, this.rnd() * 7] // no two boards show the same piece of grain
    const world = (x, y, z, w) => [
      e[0] * x + e[4] * y + e[8] * z + e[12] * w,
      e[1] * x + e[5] * y + e[9] * z + e[13] * w,
      e[2] * x + e[6] * y + e[10] * z + e[14] * w
    ]
    for (const v of vs) for (const u of us) points.push(at(u, v))
    const normals = points[0].length > 3 ? points.map((p) => p.slice(3)) : normalsOf(points, nu, nv, round),
      chart = this.charts.length
    this.charts.push({ w: size[0] * detail, h: size[1] * detail })
    foot ??= Math.min(...points.map(([x, y, z]) => world(x, y, z, 1)[1]))
    points.forEach(([x, y, z], i) => {
      const u = us[i % nu],
        v = vs[Math.floor(i / nu)],
        g = [u * size[0] + seat[0], v * size[1] + seat[1]]
      // Rounded, so that sheets which meet do so in the very same spot: else single pixels show what is behind them.
      L.pos.push(...world(x, y, z, 1).map((p) => Math.round(p * 2e4) / 2e4))
      L.nor.push(...world(...normals[i], 0))
      L.tone.push((color >> 16) & 255, (color >> 8) & 255, color & 255, kind * 32)
      L.grain.push(...(along ? g : g.reverse()))
      L.uv.push(chart, lay[i % nu], v)
      if (L.sinks) {
        L.stand.push(...this.stand)
        L.rise.push(chart, ...rise, foot, this.low)
      }
    })
    for (let j = 0; j < nv - 1; j++)
      for (let i = 0; i < nu - 1; i++) {
        const a = base + j * nu + i
        ;(hole?.(i, j) ? L.holes : L.index).push(a, a + 1, a + nu + 1, a, a + nu + 1, a + nu)
      }
    return chart
  }

  /**
   * A box standing on height y with its middle at x, z.
   * @param r     how round its edges are
   * @param skip  faces nobody can see, as letters: x X y Y z Z (capital: the far side of that axis)
   */
  box(x, y, z, w, h, d, look, { r = 0, skip = y <= 0 ? 'y' : '', detail = 1 } = {}) {
    if (w <= 0 || h <= 0 || d <= 0) return
    const S = [w, h, d],
      C = [x, y + h / 2, z],
      long = S.indexOf(Math.max(...S)),
      foot = y + this.m.elements[13]
    r = Math.min(r, w * 0.49, h * 0.49, d * 0.49)
    FACES.forEach(([n, sign, a, b], f) => {
      if (skip.includes('XxYyZz'[f])) return
      const ks = (l) => (r ? [0, r / l, 1 - r / l, 1] : [0, 1])
      this.sheet(
        ks(S[a]),
        ks(S[b]),
        (u, v) => {
          const p = [0, 0, 0],
            q = [0, 0, 0]
          p[n] = sign * (S[n] / 2 - r)
          q[n] = sign
          p[a] = (Math.min(Math.max(u, r / S[a]), 1 - r / S[a]) - 0.5) * S[a]
          p[b] = (Math.min(Math.max(v, r / S[b]), 1 - r / S[b]) - 0.5) * S[b]
          if (r) {
            q[a] = u === 0 ? -1 : u === 1 ? 1 : 0
            q[b] = v === 0 ? -1 : v === 1 ? 1 : 0
          }
          const l = Math.hypot(...q)
          return [0, 1, 2].map((i) => C[i] + p[i] + (q[i] / l) * r).concat(q.map((c) => c / l))
        },
        look,
        {
          size: [S[a], S[b]],
          along: b === long || (a !== long && S[b] >= S[a]) ? 1 : 0,
          rise: [a === 1 ? 1 / h : 0, b === 1 ? 1 / h : 0],
          foot,
          detail
        }
      )
    })
  }

  /** A flat piece: its corner and its two edges, as [x, height, z]. Edge a × edge b is the good side. */
  patch(corner, a, b, look, { foot, detail } = {}) {
    const n = new THREE.Vector3(...a)
        .cross(new THREE.Vector3(...b))
        .normalize()
        .toArray(),
      at = (u, v) => [0, 1, 2].map((i) => corner[i] + a[i] * u + b[i] * v).concat(n),
      rise = [a[1] && 1 / a[1], b[1] && 1 / b[1]]
    return this.sheet([0, 1], [0, 1], at, look, { size: [Math.hypot(...a), Math.hypot(...b)], rise, foot, detail })
  }

  /** A rectangle on the floor, seen from above. */
  flat(x0, z0, x1, z1, y, look, detail) {
    return this.patch([x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], look, { detail })
  }

  /** A sheet of glass: standing on height y, along x or along z, whichever is not 0. */
  pane(x, y, z, w, h, d) {
    const base = this.glass.at.length / 3
    for (const [s, t] of [
      [-0.5, 0],
      [0.5, 0],
      [0.5, 1],
      [-0.5, 1]
    ]) {
      const p = new THREE.Vector3(x + s * w, y + t * h, z + s * d).applyMatrix4(this.m)
      this.glass.at.push(p.x, p.y, p.z)
      this.glass.stand.push(...this.stand)
      this.glass.foot.push(y, this.low)
    }
    this.glass.index.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }

  /**
   * A soft or round thing, from rings stacked bottom to top: [height, half width, half depth, x, z]. The last ring may shrink to nothing.
   * @param square  2 is an ellipse, larger numbers are ever squarer
   */
  round(rings, look, { square = 2, n = 20, x = 0, z = 0, detail = 1 } = {}) {
    const len = [0]
    for (let i = 1; i < rings.length; i++) {
      const [a, b] = [rings[i - 1], rings[i]]
      len.push(
        len[i - 1] + Math.max(1e-4, Math.hypot(b[0] - a[0], Math.max(Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]))))
      )
    }
    const total = len.at(-1),
      vs = len.map((l) => l / total),
      us = Array.from({ length: n + 1 }, (_, i) => i / n),
      widest = Math.max(...rings.map((q) => q[1] + q[2])),
      bow = (c) => Math.sign(c) * Math.abs(c) ** (2 / square)
    this.sheet(
      us,
      vs,
      (u, v) => {
        const [y, w, d, dx = 0, dz = 0] = rings[vs.indexOf(v)],
          a = -u * 2 * Math.PI - Math.PI / 2
        return [x + dx + bow(Math.cos(a)) * w, y, z + dz + bow(Math.sin(a)) * d]
      },
      look,
      { size: [widest * 3.4, total], round: true, detail }
    )
  }

  /** A round bar from one point to another. */
  rod(a, b, r, look, { r2 = r, n = 8 } = {}) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      l = d.length(),
      q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    this.in(new THREE.Matrix4().makeRotationFromQuaternion(q).setPosition(...a), () =>
      this.round(
        [
          [0, r, r],
          [l, r2, r2],
          [l + 0.0005, 0, 0]
        ],
        look,
        { n }
      )
    )
  }

  /**
   * Lays all surfaces out in a light map S wide and as tall as it takes, S at most. Returns a geometry for every layer and one for the
   * glass, and where in the map each sheet went.
   */
  finish(S) {
    const { spots, tall } = pack(this.charts, S),
      out = {}
    for (const [name, L] of this.layers) {
      const n = L.pos.length / 3,
        see = new Uint16Array(n * 2),
        fill = new Float32Array(n * 2)
      for (let i = 0; i < n; i++) {
        const c = spots[L.uv[i * 3]],
          u = L.uv[i * 3 + 1],
          v = L.uv[i * 3 + 2]
        // Filled edge to edge, but read half a texel further in: neighbours in the map never bleed into each other.
        see[i * 2] = ((c.x + 0.5 + u * (c.w - 1)) / S) * 65535
        see[i * 2 + 1] = ((c.y + 0.5 + v * (c.h - 1)) / tall) * 65535
        fill[i * 2] = (c.x + u * c.w) / S
        fill[i * 2 + 1] = (c.y + v * c.h) / tall
      }
      const g = (out[name] = new THREE.BufferGeometry())
      g.setAttribute('position', new THREE.Float32BufferAttribute(L.pos, 3))
      g.setAttribute(
        'normal',
        new THREE.BufferAttribute(
          Int8Array.from(L.nor, (v) => Math.round(v * 127)),
          3,
          true
        )
      )
      g.setAttribute('tone', new THREE.BufferAttribute(Uint8Array.from(L.tone), 4, true))
      g.setAttribute('grain', new THREE.Float32BufferAttribute(L.grain, 2))
      g.setAttribute('see', new THREE.BufferAttribute(see, 2, true))
      g.setAttribute('fill', new THREE.BufferAttribute(fill, 2))
      if (L.sinks) {
        const rise = new Float32Array(n * 4)
        for (let i = 0; i < n; i++) {
          const [chart, u, v, foot, low] = L.rise.slice(i * 5, i * 5 + 5),
            c = spots[chart]
          rise.set([(u * (c.w - 1)) / S, (v * (c.h - 1)) / tall, foot, low], i * 4)
        }
        g.setAttribute('stand', new THREE.Float32BufferAttribute(L.stand, 4))
        g.setAttribute('rise', new THREE.BufferAttribute(rise, 4))
      }
      // Holes come last and are not drawn. Only the light map has them, or the walls around them would have dark edges.
      g.setIndex(L.index.concat(L.holes))
      g.setDrawRange(0, L.index.length)
    }
    const glass = new THREE.BufferGeometry()
    glass.setAttribute('position', new THREE.Float32BufferAttribute(this.glass.at, 3))
    glass.setAttribute('stand', new THREE.Float32BufferAttribute(this.glass.stand, 4))
    glass.setAttribute('foot', new THREE.Float32BufferAttribute(this.glass.foot, 2))
    glass.setIndex(this.glass.index)
    return { layers: out, spots, tall, glass }
  }
}

// Normals of a sheet from its own squares: big ones count more, so narrow rounded edges stay narrow.
function normalsOf(p, nu, nv, round) {
  const sum = p.map(() => [0, 0, 0])
  for (let j = 0; j < nv - 1; j++)
    for (let i = 0; i < nu - 1; i++) {
      const at = [j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i],
        [a, b, c, d] = at.map((k) => p[k]),
        s = [0, 1, 2].map((k) => c[k] - a[k]),
        t = [0, 1, 2].map((k) => d[k] - b[k]),
        n = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]]
      for (const k of at) for (let q = 0; q < 3; q++) sum[k][q] += n[q]
    }
  if (round)
    for (let j = 0; j < nv; j++) {
      const a = sum[j * nu],
        b = sum[j * nu + nu - 1]
      for (let q = 0; q < 3; q++) a[q] = b[q] += a[q]
    }
  return sum.map((n) => {
    const l = Math.hypot(...n) || 1
    return n.map((v) => v / l)
  })
}

// Rectangles on shelves, the tallest first. When they do not fit, everything gets a little coarser and we try again.
function pack(charts, S) {
  const order = charts.map((_, i) => i).sort((a, b) => charts[b].h - charts[a].h)
  const area = charts.reduce((s, c) => s + (c.w * TEXELS + 1) * (c.h * TEXELS + 1), 0)
  for (let k = TEXELS * Math.min(1, Math.sqrt((S * S) / area)); ; k *= 0.95) {
    const out = []
    let x = 0,
      y = 0,
      row = 0
    for (const i of order) {
      const w = Math.min(S, Math.max(1, Math.ceil(charts[i].w * k))),
        h = Math.min(S, Math.max(1, Math.ceil(charts[i].h * k)))
      if (x + w > S) {
        x = 0
        y += row
        row = 0
      }
      if (y + h > S) break
      out[i] = { x, y, w, h }
      x += w
      row = Math.max(row, h)
    }
    if (out.filter(Boolean).length === charts.length) return { spots: out, tall: y + row }
  }
}
