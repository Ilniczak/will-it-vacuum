// The robot's build and the geometry of its joints. Everything here is plain maths, so tests can check what the picture shows.
// Local axes: x forward, y up, z to the robot's right. A pose is a position and three axes per link.
export const SIZE = {
  ankle: 0.075,
  shin: 0.4,
  thigh: 0.405,
  hip: 0.095,
  waist: 0.1,
  chest: 0.36,
  shoulder: 0.195,
  upper: 0.29,
  fore: 0.27,
  palm: 0.09,
  neck: 0.09,
  eye: 0.13,
  ball: 0.13,
  stand: 0.862
}

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => add(a, b, -1),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len = (a) => Math.sqrt(dot(a, a)),
  unit = (a) => {
    const l = len(a) || 1
    return [a[0] / l, a[1] / l, a[2] / l]
  },
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** Axes of a frame turned by yaw (left is negative), then pitch (up is positive), then roll about its own forward axis. */
export function axes(yaw, pitch = 0, roll = 0) {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cr = Math.cos(roll),
    sr = Math.sin(roll)
  return [
    [cy * cp, sp, sy * cp],
    [-cy * sp * cr - sy * sr, cp * cr, -sy * sp * cr + cy * sr],
    [-sy * cr + cy * sp * sr, -cp * sr, cy * cr + sy * sp * sr]
  ]
}
// Written out, not looped: this runs hundreds of times for every step the robot takes.
export const turn = (A, v) => {
    const a = A[0],
      b = A[1],
      c = A[2],
      x = v[0],
      y = v[1],
      z = v[2]
    return [a[0] * x + b[0] * y + c[0] * z, a[1] * x + b[1] * y + c[1] * z, a[2] * x + b[2] * y + c[2] * z]
  },
  into = (A, v) => [dot(A[0], v), dot(A[1], v), dot(A[2], v)],
  mul = (A, B) => B.map((c) => turn(A, c))

/** Two-bone limb from a to b: where the middle joint goes when it bends towards `pole`. `miss` is how far b is out of reach. */
function bend(a, b, l1, l2, pole) {
  const v = sub(b, a),
    d0 = len(v),
    d = Math.min(Math.max(d0, Math.abs(l1 - l2) + 0.01), (l1 + l2) * 0.9995),
    u = unit(v),
    side = unit(add(pole, u, -dot(pole, u))),
    k = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
    r = Math.sqrt(Math.max(0, l1 * l1 - k * k))
  return { mid: add(add(a, u, k), side, r), end: add(a, u, d), side, miss: Math.abs(d0 - d) }
}
const limb = (top, bottom, front) => {
  const y = unit(sub(top, bottom)),
    x = unit(add(front, y, -dot(front, y)))
  return [x, y, cross(x, y)]
}

/** Shoulders for a body bent forward by `lean`, hips at height `h` and shifted back by `back`, chest turned by `twist`. Root frame. */
function trunk({ h, back = 0, lean = 0, twist = 0, sway = 0 }) {
  const hips = [-back, h, sway],
    waist = add(hips, [0, SIZE.waist, 0]),
    chest = axes(twist, -lean),
    top = add(waist, chest[1], SIZE.chest)
  return { hips, waist, chest, top, shoulders: [1, -1].map((s) => add(top, chest[2], s * SIZE.shoulder)) }
}

/** How to bend so that the wrist gets to all these points comfortably: as little stoop and squat as possible. */
export function stoop(points, side) {
  let best = null
  for (let h = SIZE.stand; h > 0.33; h -= 0.02)
    for (let lean = 0; lean < 1.36; lean += 0.05) {
      const back = Math.sin(lean) * 0.13 + (SIZE.stand - h) * 0.2,
        t = trunk({ h, back, lean }),
        away = points.map((p) => len(sub(p, t.shoulders[side > 0 ? 0 : 1]))),
        d = Math.max(...away),
        cost = lean * lean * 0.5 + (SIZE.stand - h) ** 2 * 5 + Math.max(0, d - 0.5) * 2
      if (d <= 0.552 && Math.min(...away) > 0.2 && (!best || cost < best.cost)) best = { cost, h, lean, back }
    }
  return best
}

/** All links in world space. State: root {x, y, th}, trunk parameters, feet, hands (palm position and axes in the root frame), head. */
export function skeleton(s) {
  const R = axes(s.th),
    root = [s.x, 0, s.y],
    at = (p) => add(turn(R, p), root),
    t = trunk(s.trunk),
    parts = []
  let miss = 0
  const put = (name, pos, A) => parts.push([name, pos, A])
  put('pelvis', t.hips, axes(s.trunk.hipTurn || 0, -(s.trunk.lean || 0) * 0.35, s.trunk.roll || 0))
  put('chest', t.waist, t.chest)
  const neck = add(t.top, t.chest[1], SIZE.neck),
    head = axes(s.head.yaw, s.head.pitch)
  put('head', neck, head)
  const eye = at(add(neck, turn(head, [0.09, SIZE.eye, 0])))
  s.feet.forEach((f, i) => {
    const side = i ? -1 : 1,
      hip = add(t.hips, axes(s.trunk.hipTurn || 0)[2], side * SIZE.hip),
      F = axes(f.th - s.th, f.pitch),
      toe = into(R, [f.x - s.x, 0, f.y - s.y]),
      sole = [toe[0], f.h, toe[2]]
    // The foot rolls over its ball at push-off and over its heel at touch-down.
    const pivot = f.pitch < 0 ? SIZE.ball : -0.05,
      flat = axes(f.th - s.th),
      ankle = add(add(add(sole, flat[0], pivot), F[0], -pivot), F[1], SIZE.ankle),
      k = bend(hip, ankle, SIZE.thigh, SIZE.shin, add(flat[0], [0, 0.05, 0]))
    miss = Math.max(miss, k.miss)
    put('thigh' + i, hip, limb(hip, k.mid, flat[0]))
    put('shin' + i, k.mid, limb(k.mid, k.end, flat[0]))
    put('foot' + i, k.end, F)
  })
  const palms = s.hands.map((q, i) => {
    const side = i ? -1 : 1,
      sh = t.shoulders[i],
      A = axes(q.yaw, q.pitch, q.roll * side),
      wrist = add(q.p, A[0], -SIZE.palm),
      // Elbows point back and down. Only the arm that reaches over something keeps its elbow out to the side, off the table.
      over = s.using === i ? Math.min(1, s.trunk.lean || 0) : 0,
      pole = [-0.6 + 0.3 * over, -0.7 + 0.6 * over, (0.1 + 0.6 * over) * side],
      k = bend(sh, wrist, SIZE.upper, SIZE.fore, pole)
    miss = Math.max(miss, k.miss)
    const front = turn(t.chest, [1, 0, 0])
    put('upper' + i, sh, limb(sh, k.mid, front))
    put('fore' + i, k.mid, limb(k.mid, k.end, A[1]))
    put('hand' + i, k.end, A)
    return { pos: at(add(k.end, A[0], SIZE.palm)), axes: mul(R, A) }
  })
  return {
    /** Only the picture needs the links, and there are fewer pictures than steps. */
    get links() {
      return Object.fromEntries(parts.map(([name, pos, A]) => [name, { pos: at(pos), axes: mul(R, A) }]))
    },
    palms,
    eye,
    look: s.th + s.head.yaw,
    miss
  }
}
