// The robot's looks. Every shell is one smooth skin stretched over cross-sections, so the outline is round where the light shows it.
// Shapes are built in the frame of their joint: limbs hang down from y = 0, the chest rises from the waist, hands point along x.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SIZE } from './body.js'

export const LIGHT = 0xff7d33
const power = (v, n) => Math.sign(v) * Math.abs(v) ** (2 / n)

/** Sections [height, forward shift, half depth, half width, squareness], joined by smooth curves. */
function shell(list, seg = 40, sub = 5) {
  const rows = [],
    at = (k, i) => list[Math.min(list.length - 1, Math.max(0, i))][k],
    C = (k, i, t) => {
      const a = at(k, i - 1),
        b = at(k, i),
        c = at(k, i + 1),
        d = at(k, i + 2)
      return (
        b + ((c - a) * t) / 2 + ((2 * a - 5 * b + 4 * c - d) * t * t) / 2 + ((3 * b - a - 3 * c + d) * t * t * t) / 2
      )
    }
  for (let i = 0; i < list.length - 1; i++)
    for (let s = 0; s < sub; s++)
      rows.push(
        [0, 1, 2, 3, 4].map((k) => (k === 0 ? at(0, i) + ((at(0, i + 1) - at(0, i)) * s) / sub : C(k, i, s / sub)))
      )
  rows.push(list.at(-1))
  const P = [],
    I = []
  for (const [y, x, rx, rz, n] of rows)
    for (let a = 0; a < seg; a++) {
      const t = (a / seg) * 2 * Math.PI
      P.push(x + Math.max(rx, 0.001) * power(Math.cos(t), n), y, Math.max(rz, 0.001) * power(Math.sin(t), n))
    }
  const up = list.at(-1)[0] > list[0][0]
  for (let r = 0; r < rows.length - 1; r++)
    for (let a = 0; a < seg; a++) {
      const p = r * seg + a,
        q = r * seg + ((a + 1) % seg),
        A = p + seg,
        B = q + seg
      if (up) I.push(p, A, q, q, A, B)
      else I.push(p, q, A, q, B, A)
    }
  for (const [r, flip] of [
    [0, !up],
    [rows.length - 1, up]
  ]) {
    const c = P.length / 3
    P.push(rows[r][1], rows[r][0], 0)
    for (let a = 0; a < seg; a++) {
      const p = r * seg + a,
        q = r * seg + ((a + 1) % seg)
      if (flip) I.push(c, q, p)
      else I.push(c, p, q)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setIndex(I)
  g.computeVertexNormals()
  return g
}
/** A panel that lies on a shell: `wide` radians to each side of the front, from y0 to y1, rounded corners, proud by `lift`. */
function panel(list, wide, y0, y1, lift, round = 5) {
  const R = 14,
    seg = 72,
    P = [],
    I = [],
    row = (y) => {
      let i = 0
      while (i < list.length - 2 && list[i + 1][0] < y) i++
      const t = (y - list[i][0]) / (list[i + 1][0] - list[i][0]),
        C = (k) => {
          const a = list[Math.max(0, i - 1)][k],
            b = list[i][k],
            c = list[i + 1][k],
            d = list[Math.min(list.length - 1, i + 2)][k]
          return (
            b +
            ((c - a) * t) / 2 +
            ((2 * a - 5 * b + 4 * c - d) * t * t) / 2 +
            ((3 * b - a - 3 * c + d) * t * t * t) / 2
          )
        }
      return [1, 2, 3, 4].map(C)
    }
  for (let q = 0; q <= R; q++)
    for (let a = 0; a < seg; a++) {
      const f = (a / seg) * 2 * Math.PI,
        k = 1 - (1 - q / R) ** 2,
        t = power(Math.cos(f), round) * k * wide,
        y = (y0 + y1) / 2 + (power(Math.sin(f), round) * k * (y1 - y0)) / 2,
        [x, rx, rz, n] = row(y),
        up = lift * Math.sqrt(Math.max(0, 1 - k ** 14)) - 0.0008
      P.push(x + (rx + up) * power(Math.cos(t), n), y, (rz + up) * power(Math.sin(t), n))
    }
  for (let q = 0; q < R; q++)
    for (let a = 0; a < seg; a++) {
      const p = q * seg + a,
        b = q * seg + ((a + 1) % seg)
      I.push(p, b, p + seg, b, b + seg, p + seg)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setIndex(I)
  g.computeVertexNormals()
  return g
}
const ready = (g) => {
    g.deleteAttribute('uv')
    return g
  },
  ball = (r, x = 0, y = 0, z = 0, flat = 1) =>
    ready(new THREE.SphereGeometry(r, 28, 20).scale(1, 1, flat).translate(x, y, z)),
  disc = (r, w, x = 0, y = 0, z = 0) =>
    ready(
      new THREE.LatheGeometry(
        [
          [0, -w / 2],
          [r - 0.006, -w / 2],
          [r, -w / 2 + 0.006],
          [r, w / 2 - 0.006],
          [r - 0.006, w / 2],
          [0, w / 2]
        ].map((p) => new THREE.Vector2(...p)),
        32
      )
        .rotateX(Math.PI / 2)
        .translate(x, y, z)
    ),
  ring = (r, w, y, x = 0, sx = 1, sz = 1) =>
    ready(
      new THREE.TorusGeometry(r, w, 10, 40)
        .rotateX(Math.PI / 2)
        .scale(sx, 1, sz)
        .translate(x, y, 0)
    ),
  pill = (r, l) => ready(new THREE.CapsuleGeometry(r, l, 6, 14).rotateZ(-Math.PI / 2).translate(l / 2, 0, 0))

export function figure() {
  const M = {
    enamel: new THREE.MeshPhysicalMaterial({
      color: 0x1f6d54,
      roughness: 0.4,
      clearcoat: 0.7,
      clearcoatRoughness: 0.22
    }),
    pale: new THREE.MeshPhysicalMaterial({ color: 0xe9ece4, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.25 }),
    graphite: new THREE.MeshStandardMaterial({ color: 0x2b3231, roughness: 0.55, metalness: 0.25 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x171b1a, roughness: 0.85 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0b0f0e, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 }),
    light: new THREE.MeshBasicMaterial({ color: LIGHT })
  }
  const root = new THREE.Group(),
    links = {}
  const link = (name, parts, parent = root) => {
    const g = new THREE.Group()
    for (const [m, geos] of Object.entries(parts)) {
      const o = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos.map((q) => (q.index ? q : q))) : geos[0], M[m])
      o.castShadow = true
      g.add(o)
    }
    parent.add(g)
    if (name) {
      links[name] = g
      g.matrixAutoUpdate = false
    }
    return g
  }

  link('pelvis', {
    enamel: [
      shell([
        [-0.085, 0, 0.02, 0.03, 2.2],
        [-0.08, 0, 0.055, 0.075, 2.4],
        [-0.045, 0, 0.082, 0.118, 2.7],
        [0.01, 0, 0.09, 0.132, 2.8],
        [0.045, 0, 0.082, 0.122, 2.6],
        [0.055, 0, 0.066, 0.1, 2.4]
      ])
    ],
    graphite: [
      ball(0.062, 0, 0, SIZE.hip),
      ball(0.062, 0, 0, -SIZE.hip),
      shell([
        [0.03, 0, 0.066, 0.092, 2.3],
        [0.1, 0, 0.064, 0.088, 2.3],
        [0.14, 0, 0.066, 0.092, 2.3]
      ])
    ]
  })
  const chest = [
    [0.035, 0, 0.06, 0.085, 2.4],
    [0.045, 0, 0.085, 0.112, 2.6],
    [0.11, 0.004, 0.102, 0.13, 2.8],
    [0.2, 0.008, 0.116, 0.15, 2.9],
    [0.29, 0.006, 0.116, 0.158, 2.9],
    [0.355, 0, 0.1, 0.15, 2.7],
    [0.4, -0.004, 0.07, 0.112, 2.5],
    [0.415, -0.005, 0.045, 0.07, 2.2]
  ]
  link('chest', {
    enamel: [shell(chest, 56)],
    pale: [panel(chest, 0.86, 0.15, 0.335, 0.0035)],
    graphite: [
      ring(0.067, 0.009, -0.005, 0, 1, 1.35),
      ring(0.069, 0.009, 0.018, 0, 1, 1.35),
      ring(0.071, 0.009, 0.041, 0, 1, 1.35),
      ball(0.058, 0, SIZE.chest, 0.166),
      ball(0.058, 0, SIZE.chest, -0.166),
      shell(
        [
          [0.1, -0.095, 0.03, 0.07, 3.4],
          [0.11, -0.1, 0.045, 0.088, 3.6],
          [0.29, -0.1, 0.045, 0.094, 3.6],
          [0.3, -0.095, 0.03, 0.075, 3.4]
        ],
        40
      ),
      shell(
        [
          [0.39, 0, 0.044, 0.044, 2],
          [0.47, 0, 0.038, 0.038, 2]
        ],
        28
      )
    ],
    light: [ready(new THREE.TorusGeometry(0.017, 0.0032, 10, 36).rotateY(Math.PI / 2).translate(0.127, 0.285, 0))]
  })
  const skull = [
    [-0.008, -0.004, 0.034, 0.03, 2.2],
    [0.002, 0, 0.06, 0.055, 2.4],
    [0.04, 0.006, 0.084, 0.072, 2.5],
    [0.1, 0.004, 0.098, 0.08, 2.6],
    [0.155, -0.002, 0.094, 0.078, 2.5],
    [0.192, -0.01, 0.07, 0.06, 2.3],
    [0.205, -0.014, 0.036, 0.032, 2.1]
  ]
  link('head', {
    enamel: [shell(skull, 56)],
    glass: [panel(skull, 1.12, 0.056, 0.158, 0.003, 3.6)],
    graphite: [disc(0.026, 0.166, -0.008, 0.095)],
    light: [0.03, -0.03].map((z) =>
      ready(new THREE.SphereGeometry(0.0105, 20, 14).scale(0.42, 1.25, 1).translate(0.1035, 0.11, z))
    )
  })
  for (const [i, s] of [1, -1].entries()) {
    const L = SIZE
    link('upper' + i, {
      enamel: [
        shell([
          [0.05, 0, 0.022, 0.022, 2],
          [0.044, 0, 0.044, 0.042, 2.2],
          [0.01, 0, 0.06, 0.053, 2.3],
          [-0.04, 0, 0.054, 0.049, 2.4],
          [-0.13, 0, 0.044, 0.041, 2.4],
          [-0.21, 0, 0.041, 0.039, 2.3],
          [-0.232, 0, 0.032, 0.03, 2.2]
        ])
      ],
      graphite: [
        shell(
          [
            [-0.2, 0, 0.03, 0.028, 2],
            [-L.upper, 0, 0.027, 0.026, 2]
          ],
          28
        ),
        disc(0.036, 0.066, 0, -L.upper)
      ]
    })
    link('fore' + i, {
      enamel: [
        shell([
          [-0.034, 0, 0.026, 0.026, 2.2],
          [-0.05, 0, 0.041, 0.038, 2.4],
          [-0.1, 0, 0.044, 0.041, 2.4],
          [-0.18, 0, 0.036, 0.034, 2.4],
          [-0.226, 0, 0.031, 0.031, 2.3],
          [-0.234, 0, 0.026, 0.026, 2.2]
        ])
      ],
      graphite: [
        shell(
          [
            [0, 0, 0.026, 0.024, 2],
            [-0.06, 0, 0.026, 0.024, 2]
          ],
          28
        ),
        shell(
          [
            [-0.22, 0, 0.021, 0.021, 2],
            [-L.fore, 0, 0.02, 0.02, 2]
          ],
          24
        ),
        ball(0.026, 0, -L.fore)
      ],
      pale: [ring(0.0345, 0.0028, -0.19)]
    })
    link('thigh' + i, {
      enamel: [
        shell(
          [
            [0.03, 0, 0.03, 0.028, 2.1],
            [0.022, 0, 0.058, 0.05, 2.3],
            [-0.03, 0.004, 0.078, 0.064, 2.5],
            [-0.12, 0.006, 0.077, 0.064, 2.5],
            [-0.24, 0.006, 0.063, 0.055, 2.5],
            [-0.325, 0.006, 0.054, 0.049, 2.4],
            [-0.35, 0.006, 0.042, 0.038, 2.2]
          ],
          44
        )
      ],
      graphite: [
        shell(
          [
            [-0.31, 0, 0.036, 0.034, 2],
            [-L.thigh, 0, 0.034, 0.032, 2]
          ],
          28
        ),
        disc(0.046, 0.086, 0, -L.thigh)
      ]
    })
    link('shin' + i, {
      enamel: [
        shell(
          [
            [-0.036, 0.004, 0.03, 0.03, 2.2],
            [-0.05, 0.002, 0.05, 0.045, 2.4],
            [-0.11, -0.006, 0.058, 0.05, 2.5],
            [-0.2, -0.006, 0.05, 0.044, 2.5],
            [-0.3, 0, 0.038, 0.036, 2.4],
            [-0.342, 0.002, 0.034, 0.033, 2.3],
            [-0.35, 0.002, 0.026, 0.026, 2.2]
          ],
          44
        )
      ],
      graphite: [
        shell(
          [
            [0, 0, 0.034, 0.032, 2],
            [-0.07, 0, 0.034, 0.032, 2]
          ],
          28
        ),
        shell(
          [
            [-0.33, 0, 0.022, 0.022, 2],
            [-L.shin, 0, 0.022, 0.022, 2]
          ],
          24
        ),
        ball(0.034, 0, -L.shin)
      ],
      pale: [ball(0.034, 0.03, -0.004, 0, 0.92)]
    })
    // The foot: its frame sits at the ankle, the sole is SIZE.ankle below.
    const h = -L.ankle
    link('foot' + i, {
      rubber: [
        shell(
          [
            [h, 0.045, 0.118, 0.043, 2.9],
            [h + 0.004, 0.045, 0.124, 0.0475, 2.9],
            [h + 0.02, 0.045, 0.124, 0.0475, 2.9],
            [h + 0.023, 0.045, 0.12, 0.044, 2.9]
          ],
          48
        )
      ],
      enamel: [
        shell(
          [
            [h + 0.018, 0.045, 0.119, 0.044, 2.8],
            [h + 0.034, 0.042, 0.115, 0.044, 2.7],
            [h + 0.052, 0.024, 0.088, 0.041, 2.5],
            [h + 0.068, 0.004, 0.056, 0.036, 2.3],
            [h + 0.076, -0.002, 0.036, 0.028, 2.1]
          ],
          48
        )
      ]
    })
    // The hand: palm around x = SIZE.palm, fingers beyond it. They curl towards the inner side, away from `s`.
    const palm = shell(
      [
        [0.012, 0, 0.017, 0.022, 2.3],
        [0.03, 0, 0.0165, 0.036, 2.8],
        [0.075, 0, 0.0145, 0.042, 3],
        [0.1, 0, 0.0125, 0.042, 3],
        [0.11, 0, 0.007, 0.036, 2.6]
      ],
      36
    )
      .rotateZ(-Math.PI / 2)
      .rotateX(Math.PI / 2)
    const hand = link('hand' + i, {
      graphite: [
        palm,
        shell(
          [
            [0, 0, 0.02, 0.02, 2],
            [0.03, 0, 0.018, 0.02, 2.2]
          ],
          24
        ).rotateZ(-Math.PI / 2)
      ],
      pale: [
        ready(
          new THREE.CylinderGeometry(0.0135, 0.0135, 0.0022, 28).rotateX(Math.PI / 2).translate(0.066, 0, s * 0.0148)
        )
      ]
    })
    const finger = (x, y, z, lengths, r) => {
      let at = hand
      const joints = []
      lengths.forEach((l, k) => {
        const g = new THREE.Group()
        g.position.set(k ? lengths[k - 1] : x, k ? 0 : y, k ? 0 : z)
        const o = new THREE.Mesh(pill(r * (1 - k * 0.07), l), k === lengths.length - 1 ? M.rubber : M.graphite)
        o.castShadow = true
        g.add(o)
        at.add(g)
        at = g
        joints.push(g)
      })
      return joints
    }
    hand.fingers = [0.0315, 0.0108, -0.0108, -0.0315].map((y) => finger(0.105, y, 0, [0.04, 0.03, 0.022], 0.0084))
    hand.thumb = finger(0.038, 0.031, -s * 0.004, [0.045, 0.034], 0.0098)
    hand.side = s
  }

  const m = new THREE.Matrix4(),
    v = (a) => new THREE.Vector3(...a)
  return {
    root,
    links,
    materials: M,
    /** Put every part where the skeleton says: `where` are its links, `fists` the joint angles of the two hands. */
    set(where, fists) {
      for (const [name, g] of Object.entries(links)) {
        const l = where[name]
        m.makeBasis(v(l.axes[0]), v(l.axes[1]), v(l.axes[2])).setPosition(...l.pos)
        g.matrix.copy(m)
        g.matrixWorldNeedsUpdate = true
      }
      fists.forEach((f, i) => {
        const h = links['hand' + i]
        h.fingers.forEach((j) =>
          j.forEach((g, k) => {
            g.rotation.y = h.side * f[k]
          })
        )
        h.thumb.forEach((g, k) => {
          g.rotation.y = h.side * f[3 + k]
        })
      })
    }
  }
}

/** The things themselves, standing on y = 0, front along x. */
export function props() {
  const glaze = (c, r = 0.35) =>
      new THREE.MeshPhysicalMaterial({
        color: c,
        roughness: r,
        clearcoat: 0.4,
        clearcoatRoughness: 0.2,
        side: THREE.DoubleSide
      }),
    matt = (c, r = 0.8, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...x }),
    lathe = (pts, mat, seg = 48) => {
      const c = new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p)))
      return new THREE.Mesh(new THREE.LatheGeometry(c.getPoints(pts.length * 5), seg), mat)
    },
    group = (...o) => {
      const g = new THREE.Group()
      g.add(...o)
      g.traverse((q) => {
        if (q.isMesh) q.castShadow = true
      })
      return g
    }
  const mug = (c) =>
      group(
        lathe(
          [
            [0, 0.002],
            [0.03, 0.001],
            [0.036, 0.006],
            [0.04, 0.045],
            [0.042, 0.092],
            [0.0405, 0.095],
            [0.0385, 0.092],
            [0.0365, 0.045],
            [0.033, 0.01],
            [0, 0.007]
          ],
          glaze(c)
        )
      ),
    bowl = (c) =>
      group(
        lathe(
          [
            [0, 0.004],
            [0.028, 0.001],
            [0.034, 0.003],
            [0.05, 0.02],
            [0.067, 0.045],
            [0.075, 0.065],
            [0.0725, 0.0655],
            [0.063, 0.045],
            [0.046, 0.023],
            [0.028, 0.011],
            [0, 0.009]
          ],
          glaze(c)
        )
      )
  const slab = (w, h, d, r, mat, y = 0) => {
    const s = new THREE.Shape()
    s.moveTo(-w / 2 + r, -d / 2)
    s.lineTo(w / 2 - r, -d / 2)
    s.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r)
    s.lineTo(w / 2, d / 2 - r)
    s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2)
    s.lineTo(-w / 2 + r, d / 2)
    s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r)
    s.lineTo(-w / 2, -d / 2 + r)
    s.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2)
    const b = Math.min(h * 0.24, 0.0035)
    return new THREE.Mesh(
      new THREE.ExtrudeGeometry(s, {
        depth: h - 2 * b,
        bevelSize: b,
        bevelThickness: b,
        bevelOffset: -b,
        bevelSegments: 3,
        curveSegments: 6
      })
        .rotateX(-Math.PI / 2)
        .translate(0, y + b, 0),
      mat
    )
  }
  const cover = matt(0xb8452f, 0.6),
    book = group(
      slab(0.112, 0.004, 0.176, 0.004, cover),
      slab(0.106, 0.022, 0.17, 0.003, matt(0xefe8d8, 0.95), 0.004),
      slab(0.112, 0.004, 0.176, 0.004, cover, 0.026),
      slab(0.006, 0.03, 0.176, 0.002, cover)
    )
  book.children[3].position.x = -0.054
  const remote = group(slab(0.045, 0.02, 0.165, 0.014, matt(0x1b1f1e, 0.5))),
    dots = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.002, 14), matt(0x9aa5a0, 0.5), 13),
    q = new THREE.Matrix4()
  for (let i = 0; i < 12; i++)
    dots.setMatrixAt(i, q.makeTranslation(((i % 3) - 1) * 0.0125, 0.0205, Math.floor(i / 3) * 0.018 - 0.004))
  dots.setMatrixAt(12, q.makeScale(2.6, 1, 2.6).setPosition(0, 0.0205, -0.045))
  remote.add(dots)
  const wave = (w, y, k) => {
      const g = new THREE.BoxGeometry(w, 0.009, w * 1.02, 24, 1, 24),
        P = g.attributes.position
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i),
          z = P.getZ(i)
        P.setY(i, P.getY(i) + y + Math.sin(x * 46 + k) * 0.0009 + Math.sin(z * 39 + k * 2) * 0.0011)
      }
      g.computeVertexNormals()
      return new THREE.Mesh(g, matt(k === 1 ? 0xffb057 : 0xffc67f, 0.96))
    },
    cloth = group(wave(0.15, 0.0055, 1), wave(0.146, 0.0145, 2.3))
  const ballSkin = document.createElement('canvas')
  ballSkin.width = 512
  ballSkin.height = 4
  {
    const x = ballSkin.getContext('2d')
    for (let i = 0; i < 8; i++) {
      x.fillStyle = i % 2 ? '#f2ead9' : ['#ff7d33', '#2c7d63', '#e3b23c', '#b8452f'][i / 2]
      x.fillRect(i * 64, 0, 64, 4)
    }
  }
  const skin = new THREE.CanvasTexture(ballSkin)
  skin.colorSpace = THREE.SRGBColorSpace
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.06, 48, 32), matt(0xffffff, 0.55, { map: skin }))
  sphere.rotation.z = 0.5
  sphere.position.y = 0.06
  const tin = new THREE.MeshPhysicalMaterial({
      color: 0xd09a2c,
      roughness: 0.55,
      clearcoat: 0.25,
      clearcoatRoughness: 0.35,
      side: THREE.DoubleSide
    }),
    tube = (pts, r, seg = 40) =>
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 14),
        tin
      )
  const spout = tube(
      [
        [0.06, 0.03, 0],
        [0.11, 0.06, 0],
        [0.155, 0.108, 0],
        [0.2, 0.163, 0]
      ],
      0.0105
    ),
    rose = new THREE.Mesh(new THREE.CylinderGeometry(0.0225, 0.011, 0.03, 28), tin)
  rose.position.set(0.208, 0.174, 0)
  rose.rotation.z = -0.72
  const can = group(
    lathe(
      [
        [0, 0.002],
        [0.066, 0.001],
        [0.073, 0.006],
        [0.074, 0.02],
        [0.07, 0.12],
        [0.066, 0.158],
        [0.062, 0.16],
        [0.06, 0.15],
        [0.066, 0.02],
        [0, 0.012]
      ],
      tin
    ),
    tube(
      [
        [-0.066, 0.15, 0],
        [-0.11, 0.17, 0],
        [-0.146, 0.155, 0],
        [-0.15, 0.11, 0],
        [-0.147, 0.065, 0],
        [-0.115, 0.04, 0],
        [-0.07, 0.035, 0]
      ],
      0.0105,
      56
    ),
    spout,
    rose
  )
  return {
    mug: mug(0xff7d33),
    cup: mug(0xf4f2ea),
    bowl: bowl(0x3a9576),
    dish: bowl(0xf4f2ea),
    book,
    remote,
    cloth,
    ball: group(sphere),
    can
  }
}

export function basket() {
  const g = new THREE.Group(),
    mat = new THREE.MeshStandardMaterial({ color: 0xc99a5b, roughness: 0.9, side: THREE.DoubleSide }),
    N = 26
  for (let r = 0; r < 7; r++) {
    const pts = []
    for (let i = 0; i <= N * 4; i++) {
      const a = (i / (N * 4)) * 2 * Math.PI,
        R = 0.178 + r * 0.0032 + Math.sin((a * N) / 2 + (r % 2) * Math.PI) * 0.0045
      pts.push(new THREE.Vector3(Math.cos(a) * R, 0.012 + r * 0.0185, Math.sin(a) * R))
    }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 220, 0.0092, 7, true), mat))
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.0125, 12, 64).rotateX(Math.PI / 2), mat),
    base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 40), mat)
  rim.position.y = 0.139
  base.position.y = 0.018
  g.add(rim, base)
  return g
}
