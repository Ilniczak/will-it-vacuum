// Puts furniture into an empty room the way people do: the bed with its head at the wall, the sofa facing the TV, nothing in the
// way of a door. Everything is in whole centimetres and nothing depends on sines or square roots, so every browser gets the same room.
import { MARGIN, ground, parts, shape } from '../clearance.js'
import { ROBOT } from '../spec.js'
import { FURNITURE, piece as asBuilt } from './furniture.js'

const FACE = 6 // from a room's edge to the inner face of its wall
const ROOMY = 48 // a gap this wide is a way through; anything between that and a crack only collects dust
const CRACK = 2

const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
const grow = ([a, b, c, d], m) => [a - m, b - m, c + m, d + m]
const middle = ([a, b, c, d]) => [(a + c) / 2, (b + d) / 2]
const far = (a, b) => {
  const [x, y] = middle(a),
    [p, q] = middle(b)
  return Math.abs(x - p) + Math.abs(y - q)
}
const cm = (type) => FURNITURE[type].size.map((v) => Math.round(v * 100))

/**
 * The outline of a few rectangles that belong together: [{ side, pos, a, b }]. Sides go round like a clock: 0 the top wall,
 * 1 the right one, 2 the bottom one, 3 the left one, so furniture with its back to a wall is turned by side * 90 degrees.
 */
export function edges(rects) {
  const out = []
  for (const side of [0, 1, 2, 3]) {
    const flat = side % 2 === 0,
      [lo, hi, own, other] = flat ? [0, 2, side ? 3 : 1, side ? 1 : 3] : [1, 3, side === 1 ? 2 : 0, side === 1 ? 0 : 2],
      parts = []
    for (const r of rects) {
      let runs = [[r[lo], r[hi]]]
      for (const q of rects)
        if (q !== r && q[other] === r[own])
          runs = runs.flatMap(([a, b]) =>
            [
              [a, Math.min(b, q[lo])],
              [Math.max(a, q[hi]), b]
            ].filter(([s, e]) => e > s)
          )
      for (const [a, b] of runs) parts.push({ side, pos: r[own], a, b })
    }
    parts.sort((p, q) => p.pos - q.pos || p.a - q.a)
    for (const p of parts) {
      const last = out.at(-1)
      if (last && last.side === side && last.pos === p.pos && last.b === p.a) last.b = p.b
      else out.push(p)
    }
  }
  return out
}

/** A box standing against a wall: `t` along the wall, `w` wide, `d` deep, `off` away from it. */
export const against = ({ side, pos }, t, w, d, off = 0) =>
  side === 0
    ? [t, pos + FACE + off, t + w, pos + FACE + off + d]
    : side === 2
      ? [t, pos - FACE - off - d, t + w, pos - FACE - off]
      : side === 3
        ? [pos + FACE + off, t, pos + FACE + off + d, t + w]
        : [pos - FACE - off - d, t, pos - FACE - off, t + w]

// The strip of floor `deep` centimetres deep that a piece looks at when its back is to the wall `side`.
const before = (side, [a, b, c, d], deep) =>
  side === 0
    ? [a, d, c, d + deep]
    : side === 2
      ? [a, b - deep, c, b]
      : side === 3
        ? [c, b, c + deep, d]
        : [a - deep, b, a, d]

/**
 * One room being furnished. `holes`: its doors and windows, [{ side, pos, a, b, kind, sill, leaf }]. `study`: the parameters of the study
 * mode (see generate.js). Then only people decide where things go, and no gap is too narrow for anybody's taste.
 */
export class Interior {
  constructor(rects, holes, rnd, study = null) {
    Object.assign(this, { rects, holes, rnd, study, items: [], keep: [], glass: [], use: [], swing: [] })
    this.walls = edges(rects).map((w) => ({ ...w, a: w.a + FACE, b: w.b - FACE }))
    // Everything that is not the room is as solid as a cupboard.
    const cuts = (lo, hi) => {
        const v = [...new Set(rects.flatMap((r) => [r[lo], r[hi]]))].sort((p, q) => p - q)
        return [v[0] - 300, ...v, v.at(-1) + 300]
      },
      xs = cuts(0, 2),
      ys = cuts(1, 3)
    this.solid = []
    for (let j = 0; j < ys.length - 1; j++)
      for (let i = 0; i < xs.length - 1; i++) {
        const box = [xs[i], ys[j], xs[i + 1], ys[j + 1]]
        if (!rects.some((r) => hit(r, box))) this.solid.push(grow(box, FACE))
      }
    this.shell = this.solid.length
    for (const h of holes) {
      const w = h.b - h.a
      if (h.kind === 'window') {
        if (h.sill) this.glass.push(against(h, h.a, w, 70))
        else this.keep.push(against(h, h.a, w, 60))
      } else {
        this.keep.push(against(h, h.a - 4, w + 8, h.leaf ? w + 4 : 70))
        this.swing.push(against(h, h.a, w, h.leaf ? w : 40))
      }
    }
    this.area = rects.reduce((s, [a, b, c, d]) => s + (c - a) * (d - b), 0) / 1e4
    this.box = [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...rects.map((r) => r[k])))
  }

  indoors(box) {
    return !this.solid.slice(0, this.shell).some((s) => hit(s, box))
  }
  /** Nothing stands there, and unless it is only to `walk` on, nobody needs the floor. */
  free(box, walk = false) {
    return !this.solid.some((s) => hit(s, box)) && (walk || !this.keep.some((s) => hit(s, box)))
  }

  /** Free floor between one side of a box and whatever stands there. */
  gap([a, b, c, d], side) {
    let best = 1000
    for (const s of this.solid)
      if (side % 2 ? s[1] < d && b < s[3] : s[0] < c && a < s[2]) {
        const g = side === 0 ? b - s[3] : side === 1 ? s[0] - c : side === 2 ? s[1] - d : a - s[2]
        if (g >= 0 && g < best) best = g
      }
    return best
  }

  /** How many sides of a box leave a gap that is neither closed nor wide enough to walk through. */
  cracks(box) {
    if (this.study) return 0
    let n = 0
    for (let side = 0; side < 4; side++) {
      const g = this.gap(box, side)
      if (g > CRACK && g < ROOMY) n++
    }
    // Corner to corner counts too.
    for (const s of this.solid) {
      const x = Math.max(s[0] - box[2], box[0] - s[2]),
        y = Math.max(s[1] - box[3], box[1] - s[3])
      if (x > 0 && y > 0 && x * x + y * y < ROOMY * ROOMY) n++
    }
    return n
  }

  /** Every place along the walls where a box fits with `front` centimetres to stand before it. */
  spots(w, d, { front = 0, tall = false, off = 0, step = 10, walls = this.walls } = {}) {
    const out = []
    for (const wall of walls) {
      const last = wall.b - w,
        first = this.study ? 1 + Math.floor(this.rnd() * step) : step // or all gaps would be multiples of a step
      for (let t = wall.a; t <= last; t = t < last && t + step > last ? last : t + (t === wall.a ? first : step)) {
        const box = against(wall, t, w, d, off),
          use = front && before(wall.side, box, front)
        if (!this.free(box) || (tall && this.glass.some((g) => hit(g, box)))) continue
        if (front && !this.free(use, true)) continue
        out.push({ wall, side: wall.side, t, box, corner: t === wall.a || t === last, use })
      }
    }
    return out
  }

  /** The best `n` of the scored options, none of them almost the same as a better one. */
  pick(options, n) {
    const out = []
    options.sort((p, q) => q.score - p.score)
    for (const o of options) {
      if (out.length === n) break
      if (!out.some((p) => p.side === o.side && far(p.box, o.box) < 40)) out.push(o)
    }
    return out
  }

  /**
   * Furnishes in steps. Each step offers [{ score, box, side, put: [pieces], hold: [floor to leave free] }]; the best few of every step
   * are tried with the best few of the next, and the combination that scores highest stays. A step that is not a `must` may be left out.
   */
  arrange(steps, tries = 4) {
    let best = null
    const go = (k, score, done) => {
      if (k === steps.length) {
        if (!best || score > best.score) best = { score, done }
        return
      }
      const { must = false, options } = steps[k],
        found = this.pick(
          options(done).map((o) => ({ ...o, score: o.score + this.rnd() * 0.4 })),
          tries
        )
      for (const o of found) {
        const mark = this.solid.length,
          held = this.keep.length
        this.solid.push(...o.put.filter((p) => !p.flat).map((p) => p.box))
        this.keep.push(...(o.hold || []))
        go(k + 1, score + o.score, [...done, o])
        this.solid.length = mark
        this.keep.length = held
      }
      if (!must || !found.length) go(k + 1, score - (must ? 20 : 0), [...done, null])
    }
    go(0, 0, [])
    best.done.forEach((o, k) => {
      if (o) this.settle(o)
      else if (steps[k].must) this.flaw = true
    })
    return best.done
  }

  add(p) {
    this.items.push(p)
    if (!p.flat) this.solid.push(p.box)
  }
  settle(o) {
    for (const p of o.put) this.add(p)
    this.keep.push(...(o.hold || []))
    if (o.use) this.use.push(o.use) // the floor somebody stands on to use it
  }

  /** One more piece where it fits best, or nothing. */
  extra(options) {
    const [o] = this.pick(
      options.map((q) => ({ ...q, score: q.score + this.rnd() * 0.4 })),
      1
    )
    if (o) this.settle(o)
    return o
  }

  door() {
    return this.holes.find((h) => h.kind !== 'window')
  }
  fromDoor(box) {
    const d = this.door()
    return d ? far(box, against(d, d.a, d.b - d.a, 10)) : 0
  }
  behindGlass(box) {
    return this.glass.some((g) => hit(g, box))
  }

  /**
   * How the room looks when people have lived in it for a week: chairs stand pulled out, and nothing loose stands quite where it was put.
   * Only for the study mode, whose `chairs` and `off` say by how many centimetres.
   */
  live() {
    const { rnd, study, solid, shell } = this,
      mm = (v) => Math.round(v * 10) / 10,
      // Small distances are more likely than big ones: half of them lie in the first quarter of the range.
      some = ([lo, hi], u = rnd()) => lo + (hi - lo) * u * u
    this.items
      .filter((p) => !p.flat)
      .forEach((p, k) => {
        const at = shell + k,
          // A chair is still under its table when it sets off.
          free = (box) =>
            !solid.some((s, j) => j !== at && hit(s, box) && !hit(s, p.box)) && !this.swing.some((s) => hit(s, box)),
          move = (dx, dy) => {
            const [a, b, c, d] = p.box,
              box = [a + dx, b + dy, c + dx, d + dy].map(mm)
            if (!free(box)) return false
            p.box = solid[at] = box
            return true
          }
        if (p.pull) for (let far = some(study.chairs); far > 0 && !move(p.pull[0] * far, p.pull[1] * far);) far -= 5
        else if (LOOSE.test(p.type))
          for (const [side, dx, dy] of [
            [0, 0, 1],
            [1, -1, 0],
            [2, 0, -1],
            [3, 1, 0]
          ])
            if (this.gap(p.box, side) === 0) {
              const far = some(study.off)
              move(dx * far, dy * far)
            }
      })
  }
}
// What people push around. Kitchens, bathrooms and wardrobes stay where they were built in.
const LOOSE =
  /^(sofa|loveseat|armchair|coffeeTable|tv|bookshelf|bed|singleBed|nightstand|dresser|desk|shoeCabinet|plant|floorLamp)$/

/** A piece filling a box, with its back to `side`. */
const piece = (type, box, side, more = {}) => ({ type, box, rot: side * 90, ...more })

/** Pieces that simply stand at a wall: cupboards, shelves, drawers. */
const stand = (room, type, widths, d, { front = 70, tall = false, score = () => 0 } = {}) =>
  widths.flatMap((w) =>
    room.spots(w, d, { front, tall }).map((s) => ({
      ...s,
      score: w / 100 + (s.corner ? 0.6 : 0) - room.cracks(s.box) * 0.8 + score(s, w),
      put: [piece(type, s.box, s.side)],
      hold: [before(s.side, s.box, front)]
    }))
  )

/** A table in the open with its chairs, or pushed to a wall. `seats`: 2, 4 or 6. */
function tables(room, seats, near) {
  const out = [],
    long = seats === 6 ? 180 : seats === 4 ? 140 : 80,
    deep = seats === 2 ? 80 : 90,
    OUT = 36, // what a chair sticks out from under the table
    [x0, y0, x1, y1] = room.box
  const chairs = (box, flat) => {
    const [cx, cy] = middle(box),
      l = long / 2,
      d = deep / 2,
      at = [],
      along = seats === 2 ? [] : [-long / 4 + 3, long / 4 - 3]
    for (const t of along) at.push([t, -d, 0], [t, d, 2])
    if (seats === 6 || seats === 2) at.push([-l, 0, 3], [l, 0, 1])
    return at.map(([u, v, side]) => {
      const pull = 8 + Math.floor(room.rnd() * 7),
        turn = Math.floor(room.rnd() * 25) - 12,
        s = flat ? side : [1, 2, 3, 0][side],
        [du, dv] = [
          [0, -pull],
          [pull, 0],
          [0, pull],
          [-pull, 0]
        ][s],
        [px, py] = flat ? [cx + u + du, cy + v + dv] : [cx - v + du, cy + u + dv],
        away = [Math.sign(du), Math.sign(dv)],
        box = [px - 23, py - 23, px + 23, py + 23]
      return { type: 'chair', box, rot: (s * 90 + turn + 360) % 360, pull: away }
    })
  }
  const [ox, oy] = room.study ? [0, 1].map(() => Math.floor(room.rnd() * 10)) : [0, 0]
  for (const flat of [true, false]) {
    const w = flat ? long : deep,
      h = flat ? deep : long,
      // chairs stand on the long sides, and at the ends when there are two or six
      mx = seats === 2 ? (flat ? OUT : 0) : flat ? (seats === 6 ? OUT : 0) : OUT,
      my = seats === 2 ? (flat ? 0 : OUT) : flat ? OUT : seats === 6 ? OUT : 0
    for (let y = y0 + FACE + oy; y + h + 2 * my <= y1 - FACE; y += 10)
      for (let x = x0 + FACE + ox; x + w + 2 * mx <= x1 - FACE; x += 10) {
        const zone = [x, y, x + w + 2 * mx, y + h + 2 * my]
        if (!room.free(zone)) continue
        const cracks = room.cracks(zone),
          box = [x + mx, y + my, x + mx + w, y + my + h]
        out.push({ box: zone, side: flat ? 0 : 1, table: box, score: 1 - cracks * 1.2 + near(zone), flat, use: zone })
      }
  }
  return room.pick(out, 6).map((o) => ({
    ...o,
    put: [{ type: 'diningTable', box: o.table, rot: o.flat ? 0 : 90, size: [long, deep] }, ...chairs(o.table, o.flat)]
  }))
}

/** A line of kitchen units with the fridge at one end. */
const units = (room, lengths, near, front = 95) =>
  lengths.flatMap((l) =>
    room.spots(l, 66, { front }).flatMap((s) =>
      [0, 1].flatMap((end) => {
        const cut = (from, to, d) => against(s.wall, s.t + from, to - from, d),
          fridge = end ? cut(l - 60, l, 66) : cut(0, 60, 66)
        if (room.behindGlass(fridge)) return []
        // The fridge belongs in the corner, not in the middle of the room.
        const outer = end ? s.t + l === s.wall.b : s.t === s.wall.a
        return {
          ...s,
          score: l / 90 + (s.corner ? 0.8 : 0) + (outer ? 0.7 : 0) - room.cracks(s.box) * 0.8 + near(s.box),
          put: [piece('fridge', fridge, s.side), piece('counter', end ? cut(0, l - 60, 62) : cut(60, l, 62), s.side)],
          hold: [before(s.side, s.box, front)]
        }
      })
    )
  )

/** The sofa and the TV it looks at, with a rug and a low table between them. */
function lounge(room, near, sofas = [240, 210, 180]) {
  const out = []
  for (const w of sofas) {
    const big = w > 170,
      d = big ? 95 : 82,
      tv = w > 200 ? 180 : 150
    for (const s of room.spots(tv, 38, { front: 200 })) {
      const [cx, cy] = middle(s.box),
        level = s.side % 2 === 0,
        across = room.gap(s.box, (s.side + 2) % 4)
      // Straight at the far wall when that is a good distance, else in the middle of the room with a way round behind it.
      for (const dist of new Set([across - d, 250, 280])) {
        const behind = across - d - dist
        if (dist < 200 || dist > 340 || (behind > CRACK && behind < 75 && !room.study)) continue
        for (const slip of [0, -30, 30]) {
          const c = (level ? cx : cy) + slip,
            a = c - w / 2,
            near0 = [s.box[0] - dist - d, s.box[1] - dist - d, s.box[2] + dist, s.box[3] + dist],
            box =
              s.side === 0
                ? [a, near0[3], a + w, near0[3] + d]
                : s.side === 2
                  ? [a, near0[1], a + w, near0[1] + d]
                  : s.side === 3
                    ? [near0[2], a, near0[2] + d, a + w]
                    : [near0[0], a, near0[0] + d, a + w]
          if (!room.free(box)) continue
          const zone = [
            Math.min(box[0], s.box[0]),
            Math.min(box[1], s.box[1]),
            Math.max(box[2], s.box[2]),
            Math.max(box[3], s.box[3])
          ]
          const between = before((s.side + 2) % 4, box, dist)
          if (!room.free(between, true)) continue
          const onWay = room.keep.filter((k) => hit(k, between)).length,
            onWall = behind <= CRACK
          out.push({
            box: zone,
            side: s.side,
            tv: s.box,
            sofa: box,
            dist,
            between,
            score:
              w / 100 +
              (onWall ? 1 : 0.3) +
              (room.behindGlass(s.box) ? -2.5 : 0) -
              onWay * 0.7 -
              Math.abs(slip) / 100 -
              Math.abs(dist - 260) / 200 -
              room.cracks(box) * 0.5 -
              room.cracks(s.box) * 0.4 +
              near(zone),
            put: [piece('tv', s.box, s.side), piece(big ? 'sofa' : 'loveseat', box, (s.side + 2) % 4)],
            hold: [between],
            use: between
          })
        }
      }
    }
  }
  return out
}

function comforts(room, seat) {
  if (!seat) return
  const { sofa, between, side, dist } = seat,
    back = (side + 2) % 4,
    level = side % 2 === 0,
    [cx, cy] = middle(sofa),
    w = level ? sofa[2] - sofa[0] : sofa[3] - sofa[1],
    // a point in front of the sofa: `f` forward from its front edge, `u` along it
    at = (f, u) =>
      back === 0
        ? [cx + u, sofa[3] + f]
        : back === 2
          ? [cx + u, sofa[1] - f]
          : back === 3
            ? [sofa[2] + f, cy + u]
            : [sofa[0] - f, cy + u],
    around = ([x, y], along, deep) =>
      level
        ? [x - along / 2, y - deep / 2, x + along / 2, y + deep / 2]
        : [x - deep / 2, y - along / 2, x + deep / 2, y + along / 2]
  const color = room.colour(),
    deep = dist > 250 ? 170 : 150
  for (const l of w > 200 ? [250, 200, 160] : [200, 160]) {
    const box = around(at(dist * 0.42, 0), l, deep)
    if (!room.indoors(box)) continue
    room.items.push({ type: 'rug', flat: true, box, rot: back * 90, size: [l, deep], color })
    break
  }
  const reach = room.study ? 60 + Math.floor(room.rnd() * 25) : 72, // from the sofa to the middle of the table
    table = around(at(reach, 0), 100, 58)
  if (room.free(table, true)) room.add({ type: 'coffeeTable', box: table, rot: back * 90, size: [100, 58] })
  // An armchair half turned to the TV, on the side with more room.
  if (room.rnd() < 0.7)
    for (const s of room.rnd() < 0.5 ? [1, -1] : [-1, 1]) {
      const spot = at(95, s * (w / 2 + 42)),
        box = around(spot, 104, 104)
      if (!room.free(box) || room.cracks(box)) continue
      const turn = (back * 90 + s * (back < 2 ? 1 : -1) * (60 + Math.floor(room.rnd() * 20)) + 720) % 360
      room.add({ type: 'armchair', box, rot: turn })
      break
    }
  // The lamp stands at the end of the sofa, where people read.
  for (const s of [1, -1]) {
    const box = around(at(-(level ? sofa[3] - sofa[1] : sofa[2] - sofa[0]) + 20, s * (w / 2 + 16)), 28, 28)
    if (room.free(box) && room.rnd() < 0.8) {
      room.add({ type: 'floorLamp', box, rot: 0 })
      break
    }
  }
}

/** Something green or tall for an empty corner. */
const corners = (room, type) => {
  const [w] = cm(type)
  return room
    .spots(w, w, { step: 5 })
    .filter((s) => s.corner && room.cracks(s.box) === 0)
    .map((s) => ({ ...s, score: room.behindGlass(grow(s.box, 60)) ? 1 : 0, put: [{ type, box: s.box, rot: 0 }] }))
}
const plant = (room, chance = 0.6) => room.rnd() < chance && room.extra(corners(room, 'plant'))

const bed = (room, type, w, d, { flank, corner = !flank }) => ({
  must: true,
  options: () =>
    room.spots(w, d, { front: 55 }).map((s) => {
      const [l, r] = s.side % 2 ? [room.gap(s.box, 0), room.gap(s.box, 2)] : [room.gap(s.box, 3), room.gap(s.box, 1)],
        side = (g) =>
          g <= CRACK
            ? corner && s.corner
              ? 0.8
              : -1.5
            : room.study
              ? Math.min(g, 70) / 28 - 1.5 // the more room to get out of bed the better, with no line anywhere
              : g < ROOMY
                ? -1.6
                : g < 55
                  ? 0.4
                  : 1,
        put = [piece(type, s.box, s.side)]
      // One width for all would pile up the gaps beside the beds at that width.
      const night = room.study ? 36 + Math.floor(room.rnd() * 20) : 42
      if (flank)
        for (const [g, t] of [
          [l, s.t - night],
          [r, s.t + w]
        ])
          if (g >= night) {
            const box = against(s.wall, t, night, 42)
            if (room.free(box)) put.push(piece('nightstand', box, s.side))
          }
      return {
        ...s,
        score:
          (room.behindGlass(s.box) ? -2 : 1) +
          side(l) +
          side(r) +
          (put.length - 1) * 0.5 -
          (flank && l < 160 && r < 160 ? Math.abs(l - r) / 120 : 0) +
          Math.min(room.fromDoor(s.box), 400) / 300 +
          (room.gap(s.box, (s.side + 2) % 4) >= 75 ? 0.4 : 0),
        put
      }
    })
})

const wardrobe = (room, widths, more = 0) => ({
  must: true,
  options: () =>
    stand(room, 'wardrobe', widths, 60, {
      front: 60,
      tall: true,
      score: (s) => more - (room.gap(s.box, (s.side + 2) % 4) < 80 ? 0.5 : 0)
    })
})

/** A desk where there is daylight, with its chair. */
const desk = (room, w) => ({
  options: () =>
    room.spots(w, 65, { front: 85 }).map((s) => {
      const c = s.t + w / 2 - 27 + Math.floor(room.rnd() * 20) - 10,
        seat = against(s.wall, c, 54, 54, 58)
      return {
        ...s,
        score: 1 + (room.behindGlass(s.box) ? 1.2 : 0) + (s.corner ? 0.5 : 0) - room.cracks(s.box) * 0.7,
        put: [
          piece('desk', s.box, s.side),
          {
            type: 'officeChair',
            box: seat,
            rot: (s.side * 90 + 180 + Math.floor(room.rnd() * 60) - 30) % 360,
            pull: [
              [0, 1],
              [-1, 0],
              [0, -1],
              [1, 0]
            ][s.side]
          }
        ]
      }
    })
})
const rugIn = (room, w, d, color) => {
  const [x0, y0, x1, y1] = room.box
  let best = null
  for (const flat of [true, false])
    for (let y = y0 + 20; y <= y1 - 20; y += 10)
      for (let x = x0 + 20; x <= x1 - 20; x += 10) {
        const box = flat ? [x, y, x + w, y + d] : [x, y, x + d, y + w]
        if (!room.free(box, true)) continue
        const score = -room.keep.filter((k) => hit(k, box)).length - far(box, room.box) / 400
        if (!best || score > best.score) best = { score, box, flat }
      }
  if (best) room.items.push({ type: 'rug', flat: true, box: best.box, rot: best.flat ? 0 : 90, size: [w, d], color })
}

const RECIPES = {
  bed(room) {
    const wide = room.area > 13 && room.rnd() < 0.5 ? 180 : 160
    room.arrange(
      [
        bed(room, 'bed', room.area < 9.5 ? 140 : wide, 206, { flank: true }),
        wardrobe(room, [260, 220, 200, 180, 160, 140, 120, 100])
      ],
      6
    )
    if (room.rnd() < 0.7) room.extra(stand(room, 'dresser', [140, 120, 100], 45, { front: 75 }))
    if (room.area > 14 && room.rnd() < 0.6) room.extra(corners(room, 'floorLamp'))
    plant(room, 0.5)
  },
  kids(room) {
    const two = room.area > 13.5 && room.rnd() < 0.5,
      one = bed(room, 'singleBed', 90, 204, { flank: false })
    room.arrange(
      [one, ...(two ? [one] : []), wardrobe(room, [180, 160, 140, 120, 100]), desk(room, room.area > 11 ? 120 : 100)],
      two ? 3 : 4
    )
    if (room.rnd() < 0.8) room.extra(stand(room, 'bookshelf', [120, 100, 80], 32, { front: 70, tall: true }))
    rugIn(room, 160, 120, room.colour())
  },
  study(room) {
    room.arrange([
      desk(room, room.area > 9 ? 160 : 140),
      {
        options: () => stand(room, 'bookshelf', [240, 200, 160, 120], 32, { tall: true, front: 80 })
      },
      { options: () => stand(room, 'loveseat', [150], 82, { front: 80 }) }
    ])
    if (room.area > 11) rugIn(room, 200, 140, room.colour())
    plant(room, 0.8)
  },
  kitchen(room) {
    room.arrange([
      { must: true, options: () => units(room, [360, 330, 300, 270, 240, 210, 180], () => 0) },
      ...(room.area > 8.5 ? [{ options: () => tables(room, room.area > 12 ? 4 : 2, () => 1) }] : [])
    ])
    plant(room, 0.3)
  },
  living(room) {
    const [seat] = room.arrange([
      { must: true, options: () => lounge(room, () => 0) },
      ...(room.dine ? [{ options: () => tables(room, room.area > 26 ? 6 : 4, () => 1) }] : []),
      { options: () => stand(room, 'bookshelf', [240, 200, 160, 120], 32, { tall: true, front: 80 }) }
    ])
    comforts(room, seat)
    plant(room, 0.9)
  },
  open(room) {
    const away = room.holes.filter((h) => h.kind === 'window'),
      dark = (box) => (away.length ? Math.min(...away.map((h) => far(box, against(h, h.a, h.b - h.a, 10)))) / 250 : 0),
      big = room.area > 30
    const cook = {
      must: true,
      options: () => units(room, big ? [360, 330, 300, 270, 240] : [300, 270, 240, 210, 180], dark, 100)
    }
    const eat = (done) => (box) => (done[0] ? -far(box, done[0].box) / 250 : 0)
    const done = room.arrange(
      [
        cook,
        { must: true, options: (d) => lounge(room, (box) => (d[0] ? Math.min(far(box, d[0].box), 600) / 300 : 0)) },
        {
          options: (d) =>
            [6, 4, 2].filter((n) => room.area > n * 6 - 2).flatMap((n) => tables(room, n, (box) => n / 4 + eat(d)(box)))
        }
      ],
      4
    )
    comforts(room, done[1])
    if (room.rnd() < 0.7) room.extra(stand(room, 'bookshelf', [200, 160, 120], 32, { tall: true, front: 80 }))
    plant(room, 0.9)
  },
  studio(room) {
    const away = room.holes.filter((h) => h.kind === 'window'),
      dark = (box) => (away.length ? Math.min(...away.map((h) => far(box, against(h, h.a, h.b - h.a, 10)))) / 200 : 0)
    const done = room.arrange(
      [
        { must: true, options: () => units(room, [240, 210, 180], dark, 90) },
        bed(room, 'bed', 140, 204, { flank: true, corner: true }),
        { must: room.area > 21, options: () => lounge(room, () => 1, [210, 150]) },
        { options: (d) => tables(room, 2, (box) => (d[0] ? -far(box, d[0].box) / 300 : 0)) },
        { options: () => stand(room, 'wardrobe', [160, 120, 100], 60, { tall: true, front: 60 }) }
      ],
      3
    )
    comforts(room, done[2])
    plant(room, 0.9)
  },
  bath(room, small) {
    const wash = {
        must: true,
        options: () => [
          ...(small ? [] : room.spots(170, 72, { front: 50 })).map((s) => ({
            ...s,
            score: (s.corner ? 1.5 : 0) - room.cracks(s.box) * 0.8 + 0.8,
            put: [piece('bathtub', s.box, s.side)]
          })),
          ...room.spots(90, 90, { front: 50 }).map((s) => ({
            ...s,
            score: (s.corner ? 1.5 : -2) - room.cracks(s.box) * 0.8 + room.rnd(),
            put: [piece('shower', s.box, s.side)]
          }))
        ]
      },
      seat = {
        must: true,
        options: () =>
          room.spots(38, 60, { front: 50 }).map((s) => {
            const [l, r] = s.side % 2 ? [0, 2] : [3, 1],
              tight = [room.gap(s.box, l), room.gap(s.box, r)].filter((g) => g < 15).length
            return {
              ...s,
              score: 1 - tight * 2 - (room.gap(s.box, (s.side + 2) % 4) < 60 ? 1 : 0),
              put: [piece('toilet', s.box, s.side)],
              hold: [grow(s.box, 15)]
            }
          })
      },
      basin = {
        must: true,
        options: () => stand(room, 'washbasin', [100, 80, 60], 46, { front: 55 })
      }
    room.arrange(
      [
        wash,
        basin,
        seat,
        ...(room.laundry && !small
          ? [{ options: () => stand(room, 'washer', [60], 60, { front: 55, score: () => 1 }) }]
          : [])
      ],
      4
    )
  },
  shower(room) {
    RECIPES.bath(room, true)
  },
  wc(room) {
    const d = room.door()
    room.arrange([
      {
        must: true,
        options: () =>
          room.spots(38, 60, { step: 5, front: 45 }).map((s) => {
            const [l, r] = s.side % 2 ? [0, 2] : [3, 1]
            return {
              ...s,
              score:
                (d && s.side === (d.side + 2) % 4 ? 2 : 0) - Math.abs(room.gap(s.box, l) - room.gap(s.box, r)) / 50,
              put: [piece('toilet', s.box, s.side)]
            }
          })
      },
      {
        must: true,
        options: () =>
          room.spots(42, 26, { step: 5, front: 40 }).map((s) => ({
            ...s,
            score: (s.corner ? 0.4 : 0) - room.fromDoor(s.box) / 400,
            put: [piece('washbasin', s.box, s.side)]
          }))
      }
    ])
  },
  hall(room) {
    const entry = room.holes.find((h) => h.kind === 'entry')
    if (entry) {
      const c = (entry.a + entry.b) / 2
      room.items.push({
        type: 'doormat',
        flat: true,
        box: against(entry, c - 40, 80, 50, 8),
        rot: ((entry.side + 2) % 4) * 90,
        size: [80, 50]
      })
    }
    const near = (s) => (entry ? -far(s.box, against(entry, entry.a, entry.b - entry.a, 10)) / 300 : 0)
    if (room.area > 6)
      room.extra(stand(room, 'wardrobe', [200, 160, 140, 120, 100], 60, { front: 95, tall: true, score: near }))
    room.extra(stand(room, 'shoeCabinet', [110, 90, 70], 30, { front: 90, score: near }))
    if (room.area > 9 && room.rnd() < 0.6) room.extra(stand(room, 'dresser', [120, 100], 40, { front: 95 }))
    plant(room, 0.35)
  },
  closet(room) {
    room.arrange([
      wardrobe(room, [300, 260, 240, 220, 200, 180, 160, 140, 120, 100]),
      {
        options: () => stand(room, 'wardrobe', [260, 220, 200, 180, 160, 140, 120, 100], 45, { front: 60, tall: true })
      }
    ])
  },
  utility(room) {
    room.arrange([
      { must: true, options: () => stand(room, 'washer', [60], 60, { front: 60 }) },
      { options: () => stand(room, 'bookshelf', [160, 140, 120, 100, 80, 60], 38, { front: 60, tall: true }) }
    ])
  }
}

/** Places where one more piece would leave a gap too narrow for most robots, in random order. */
export function narrows(room) {
  const out = []
  for (const type of ['armchair', 'dresser', 'bookshelf', 'plant']) {
    const [w, d] = type === 'dresser' ? [100, 45] : type === 'bookshelf' ? [100, 32] : cm(type)
    for (const s of room.spots(w, d, { step: 5, tall: type === 'bookshelf' })) {
      const gaps = [0, 1, 2, 3].map((side) => room.gap(s.box, side))
      if (gaps.some((g) => g >= 24 && g <= 32)) out.push({ ...piece(type, s.box, s.side), luck: room.rnd() })
    }
  }
  return out.sort((p, q) => p.luck - q.luck)
}

const SEATS = /^(chair|armchair)$/, // they may stand at any angle, so their box says nothing about their size
  sizeIn = ([a, b, c, d], rot) => (rot % 180 ? [d - b, c - a] : [c - a, d - b])
const DOCK = [24, 10], // width and depth
  WIDE = 54, // room for the biggest robot on either side
  USUAL = 38, // and for the one most people have
  CELL = 5,
  TAKEN = 0.25 // square metres around it that nobody gets to any more, wherever a dock stands

/** Where the robot lives: a free bit of wall with a straight way out of the dock. */
export function dockIn(room, k) {
  const [w, d] = DOCK,
    out = room.spots(WIDE, 125, { step: 5 }).map((s) => ({
      side: s.side,
      box: s.box,
      own: against(s.wall, s.t + (WIDE - w) / 2, w, d),
      front: middle(against(s.wall, s.t, WIDE, 0, 50)),
      score: Math.min(room.fromDoor(s.box), 300) / 300 + (s.corner ? 0.5 : 0)
    }))
  out.sort((p, q) => q.score - p.score)
  // In the other flats somebody has a look whether the robot gets everywhere, and furnishes again if it does not.
  const best = room.study ? out.find(clears(room)) : out[0]
  if (!best) return null
  room.keep.push(best.box)
  return { room: k, at: middle(best.own), heading: (best.side * 90 + 90) % 360 }
}

/**
 * Is a dock in nobody's way? The usual robot has to get from it to a door, and robots of all sizes to every door and all the floor they
 * would get to without it.
 */
function clears({ box: [x0, y0, x1, y1], solid, shell, items, holes }) {
  const m = (v) => v / 100,
    grid = { x0: m(x0), y0: m(y0), nx: Math.ceil((x1 - x0) / CELL), ny: Math.ceil((y1 - y0) / CELL), cell: m(CELL) },
    at = ([x, y]) => Math.floor((y - y0) / CELL) * grid.nx + Math.floor((x - x0) / CELL),
    thing = (box) => {
      const [a, b, c, d] = box.map(m)
      return shape('thing', [[a, b], [c, b], [c, d], [a, d]]) // prettier-ignore
    },
    // Not the boxes that things were placed by, for a robot drives between the legs of a table.
    list = [
      ...solid.slice(0, shell).map(thing),
      ...items.flatMap(({ type, box, rot, size = SEATS.test(type) ? null : sizeIn(box, rot) }) =>
        parts(asBuilt({ type, at: middle(box).map(m), rot, ...(size && { size: size.map(m) }) }), ROBOT.height, 'thing')
      )
    ],
    doors = holes.filter((h) => h.kind !== 'window').map((h) => at(middle(against(h, h.a, h.b - h.a, 0, 35)))),
    known = new Map() // where a robot gets to without a dock, by its size
  return ({ own, front }) =>
    [USUAL, WIDE].every((wide) => {
      const start = at(front),
        get = (l) => ground(grid, l, [{ at: start, out: 0, width: Infinity }], m(wide) - 2 * MARGIN)
      if (!known.get(wide)?.[start]) known.set(wide, get(list))
      const free = known.get(wide),
        left = get([...list, thing(own)]),
        gone = free.reduce((sum, v, c) => sum + v - left[c], 0)
      return (
        gone * grid.cell ** 2 < TAKEN &&
        doors.every((c) => left[c] === free[c]) &&
        (wide > USUAL || doors.some((c) => left[c]))
      )
    })
}

export function furnish(room, kind) {
  RECIPES[kind](room)
  return room.items
}
