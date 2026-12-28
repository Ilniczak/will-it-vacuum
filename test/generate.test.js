// Made-up flats: always the same for the same number, always a flat somebody could live in, always one the robot can work in.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { bodies, ground } from '../src/clearance.js'
import { fit } from '../src/fit.js'
import { compile } from '../src/plan/compile.js'
import { outline } from '../src/plan/furniture.js'
import { STUDY, generate } from '../src/plan/generate.js'
import { HALF, check, expand } from '../src/plan/plan.js'
import { robotOf } from '../src/spec.js'
import { Vacuum } from '../src/vacuum.js'
import { worldFrom } from '../src/world.js'
import { gapsOf } from '../study/homes/measure.js'
import { shutTo } from '../study/homes/reach.js'

const seeds = Array.from({ length: 36 }, (_, i) => i + 1),
  flats = seeds.map((seed) => ({ seed, plan: generate(seed) }))

test('the same number gives the same flat, today and in every browser', () => {
  const print = (p) => createHash('sha256').update(JSON.stringify(p)).digest('hex').slice(0, 12)
  assert.deepEqual(
    [1, 2, 3, 42, 1234567].map((seed) => print(generate(seed))),
    ['92aae9a85f11', 'd65431f38c2f', '03fd32b50d2e', '4af3c0a3c717', 'e6781f4c6e59'],
    'whoever has a link to a flat wants to find it again: change the generator only for a good reason'
  )
  assert.equal(new Set(flats.map(({ plan }) => print(plan))).size, flats.length, 'and other numbers give other flats')
})

test('every flat is a proper plan as it is', () => {
  for (const { seed, plan } of flats) {
    assert.deepEqual(check(plan), plan, `flat ${seed}`)
    assert.deepEqual(expand(plan).problems, [], `flat ${seed}`)
  }
})

test('every flat has what a flat needs', () => {
  const sizes = []
  for (const { seed, plan } of flats) {
    const { rooms, walls, furniture } = expand(plan),
      has = (word) => rooms.some((r) => r.name.en.toLowerCase().includes(word)),
      area = rooms.reduce(
        (s, r) => s + r.rects.reduce((t, [a, b, c, d]) => t + (c - a - 2 * HALF) * (d - b - 2 * HALF), 0),
        0
      ),
      holes = walls.flatMap((w) => w.openings.map((o) => ({ ...o, wall: w }))),
      beside = ({ wall, at, w }) => {
        const l = Math.hypot(wall.to[0] - wall.from[0], wall.to[1] - wall.from[1]),
          [ux, uy] = [0, 1].map((k) => (wall.to[k] - wall.from[k]) / l),
          [x, y] = [0, 1].map((k) => wall.from[k] + [ux, uy][k] * (at + w / 2))
        return rooms.filter(({ rects }) =>
          [-1, 1].some((s) =>
            rects.some(([a, b, c, d]) => {
              const [px, py] = [x - s * uy * 0.3, y + s * ux * 0.3]
              return px > a && px < c && py > b && py < d
            })
          )
        )
      }
    sizes.push(area)
    assert.ok(area > 24 && area < 165, `flat ${seed}: ${area} m²`)
    for (const word of ['bath', 'hall']) assert.ok(has(word), `flat ${seed}: no ${word}`)
    assert.ok(has('kitchen') || has('main room'), `flat ${seed}: no kitchen`)
    assert.equal(holes.filter((o) => o.kind === 'entry').length, 1, `flat ${seed}: one way in`)
    const lit = new Set(holes.filter((o) => o.kind === 'window').flatMap(beside)),
      open = new Set(holes.filter((o) => o.kind === 'door' || o.kind === 'passage').flatMap(beside))
    for (const r of rooms) {
      assert.ok(open.has(r) || rooms.length === 1, `flat ${seed}: no way into ${r.name.en}`)
      if (/living|main|bedroom|guest|child|teen|nursery|playroom|study/i.test(r.name.en))
        assert.ok(lit.has(r), `flat ${seed}: no window in ${r.name.en}`)
    }
    for (const f of furniture)
      for (const [x, y] of outline(f))
        assert.ok(
          rooms.some((r) => r.rects.some(([a, b, c, d]) => x > a && x < c && y > b && y < d)),
          `flat ${seed}: ${f.type} stands in a wall at ${x.toFixed(2)}, ${y.toFixed(2)}`
        )
  }
  assert.ok(Math.min(...sizes) < 35 && Math.max(...sizes) > 110, 'small ones and big ones')
})

test('the robot gets into every room, and out of its dock', () => {
  let snags = 0
  for (const { seed, plan } of flats) {
    const robot = seed % 3 ? robotOf(34, 9.5) : robotOf(42, 10),
      world = worldFrom(plan, robot),
      { home, targetIn } = new Vacuum(world),
      { blocked } = fit(world, home, world.flat)
    assert.ok(world.clearance(home.x, home.y) >= robot.radius, `flat ${seed}: no room in the dock`)
    world.rooms.forEach((r, k) => {
      const share = (targetIn[k] * 0.0025) / r.open
      assert.ok(share > 0.35, `flat ${seed}, ${r.name.en}: it gets to ${Math.round(share * 100)}% of the floor`)
    })
    if (blocked.some((b) => b.area > 0.6)) snags++
  }
  // Now and then one thing too many stands around, as in every home, but not everywhere.
  assert.ok(snags > 1 && snags < flats.length / 3, `${snags} flats with a gap that is too narrow`)
})

test('as many rooms as asked for', () => {
  for (let rooms = 1; rooms <= 6; rooms++)
    for (let seed = 1; seed <= 4; seed++) {
      const names = generate(seed, { rooms }).rooms.map((r) => r.name.en),
        lived = names.filter((n) => !/^(kitchen|bath|shower|toilet|hall|walk|utility)/i.test(n))
      assert.equal(lived.length, rooms, `${rooms} rooms, flat ${seed}: ${names}`)
    }
})

test('any number will do', () => {
  for (const seed of [0, -5, 2.5, 4294967296, 1e15, NaN, 'seven', undefined]) check(generate(seed))
  for (const rooms of [0, -3, 99, 2.4, NaN, null]) check(generate(3, { rooms }))
})

/** Square metres that robots of 34 and of 50 cm do not get to only because the dock stands where it does, whichever is more. */
function costs(plan) {
  const { flat, world, dock } = compile(plan),
    [free, left] = [null, dock].map((d) => bodies(flat, 0.095, d)),
    a = (dock.heading * Math.PI) / 180,
    square = (v, from) => Math.floor((v - from) / world.cell),
    at = square(dock.at[1] + 0.5 * Math.sin(a), world.y0) * world.nx + square(dock.at[0] + 0.5 * Math.cos(a), world.x0),
    many = (list, wide) => ground(world, list, [{ at, out: 0, width: Infinity }], wide).reduce((s, v) => s + v, 0)
  return Math.max(...[0.34, 0.5].map((wide) => (many(free, wide) - many(left, wide)) * world.cell ** 2))
}

test('a dock is in nobody’s way, whether it was drawn or has found its own place', () => {
  for (const { seed, plan } of flats.slice(0, 8)) {
    const { dock, ...rest } = plan
    assert.ok(costs(rest) < 0.4, `flat ${seed}: its own place costs ${costs(rest).toFixed(1)} square metres`)
  }
  for (const seed of [1, 2, 3, 4, 5, 6, 192, 219, 245, 254]) {
    const lost = costs(generate(seed, { study: true }))
    assert.ok(lost < 0.4, `study flat ${seed}: the dock costs ${lost.toFixed(1)} square metres`)
  }
})

// ---------- the study mode ----------
const study = seeds.slice(0, 24).map((seed) => ({ seed, plan: generate(seed, { study: true }) })),
  doorsOf = (plans) =>
    plans.flatMap(({ plan }) => plan.openings.filter((o) => o.kind === 'door').map((o) => Math.round(o.w * 100)))

test('study mode: the flats of a study stay what they were when it ran', () => {
  const print = (seed) =>
    createHash('sha256')
      .update(JSON.stringify(generate(seed, { study: true })))
      .digest('hex')
      .slice(0, 12)
  assert.deepEqual([1, 2, 3, 42].map(print), ['9be8f992f516', '507a2fd8bd42', 'bcfa38648d2a', '084fd1c665d1'])
})

test('study mode: a proper flat, nothing in a wall and nothing in anything else', () => {
  for (const { seed, plan } of study) {
    assert.deepEqual(check(plan), plan, `flat ${seed}`)
    const { rooms, furniture, problems } = expand(plan),
      solid = furniture.filter((f) => f.low !== 'flat')
    assert.deepEqual(problems, [], `flat ${seed}`)
    for (const f of solid)
      for (const [x, y] of outline(f))
        assert.ok(
          rooms.some((r) => r.rects.some(([a, b, c, d]) => x > a && x < c && y > b && y < d)),
          `flat ${seed}: ${f.type} stands in a wall`
        )
    const heavy = solid
      .filter((f) => (f.rot || 0) % 90 === 0 && !/chair/i.test(f.type))
      .map((f) => ({
        type: f.type,
        box: [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...outline(f).map((p) => p[k % 2])))
      }))
    heavy.forEach((p, i) => {
      for (const q of heavy.slice(i + 1)) {
        const deep = [0, 1].map((k) => Math.min(p.box[k + 2], q.box[k + 2]) - Math.max(p.box[k], q.box[k]))
        assert.ok(Math.min(...deep) < 0.002, `flat ${seed}: ${p.type} stands in ${q.type}`)
      }
    })
  }
})

test('study mode: a person gets from the front door into every room, chairs aside', () => {
  for (const { seed, plan } of study) {
    const flat = expand(plan),
      bare = {
        ...flat,
        rooms: flat.rooms.map((r, kind) => ({ ...r, kind })),
        furniture: flat.furniture.filter((f) => !/^(chair|officeChair)$/.test(f.type))
      },
      way = plan.openings.find((o) => o.kind === 'entry').at
    assert.deepEqual(shutTo(bare, way, [0.4], 0.02), { 0.4: [] }, `flat ${seed}`)
  }
})

test('study mode: doors are as wide as asked for', () => {
  const wide = doorsOf(study)
  assert.ok(wide.every((w) => [...STUDY.doors.room, ...STUDY.doors.small].includes(w)))
  assert.ok(new Set(wide).size > 10, 'and not all the same')
  const narrow = seeds
    .slice(0, 6)
    .map((seed) => ({ plan: generate(seed, { study: true, doors: { room: [69], small: [57] } }) }))
  assert.deepEqual([...new Set(doorsOf(narrow))].sort(), [57, 69])
})

test('study mode: chairs stand out and furniture stands off as far as asked for', () => {
  // How far the middle of every chair is from the edge of its table, on average.
  const out = (chairs) => {
    const far = seeds.slice(0, 16).flatMap((seed) => {
      const { furniture } = generate(seed, { study: true, chairs })
      return furniture.flatMap((t, i) => {
        if (t.type !== 'diningTable') return []
        const [w, d] = (t.rot || 0) % 180 ? [t.size[1], t.size[0]] : t.size,
          last = furniture.findIndex((f, k) => k > i && f.type !== 'chair')
        return furniture
          .slice(i + 1, last < 0 ? undefined : last)
          .map((c) => Math.max(Math.abs(c.at[0] - t.at[0]) - w / 2, Math.abs(c.at[1] - t.at[1]) - d / 2))
      })
    })
    return far.reduce((s, v) => s + v, 0) / far.length
  }
  const [none, some] = [out([0, 0]), out([20, 20])]
  assert.ok(none > 0.08 && none < 0.15, `pushed in: ${none}`)
  assert.ok(some - none > 0.12 && some - none <= 0.2, `pulled out by 20 cm where there is room: ${some - none}`)
  // Beds stand with their heads at the wall.
  const beds = (off) =>
    seeds.slice(0, 16).flatMap((seed) => {
      const plan = generate(seed, { study: true, off })
      return gapsOf(expand({ ...plan, furniture: plan.furniture.filter((f) => f.type === 'bed') }))
    })
  assert.equal(beds([0, 0]).filter((g) => g < 0.05).length, 0)
  assert.ok(beds([5, 5]).filter((g) => Math.abs(g - 0.05) < 0.002).length > 8)
})

test('study mode knows nothing about robots: gaps just under 48 cm are as common as gaps just over it', () => {
  const step = (options) => {
      const gaps = Array.from({ length: 72 }, (_, k) => gapsOf(expand(generate(k + 1, options)))).flat(),
        count = (a, b) => gaps.filter((g) => g >= a && g < b).length
      return count(0.48, 0.52) / count(0.44, 0.48)
    },
    [study, usual] = [step({ study: true }), step()]
  assert.ok(study > 0.7 && study < 1.35, `study mode: ${study}`)
  assert.ok(usual > 1.4, `the usual flats avoid narrow gaps, so the measure sees a step in them: ${usual}`)
})
