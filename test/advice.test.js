import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { advisor, consult } from '../src/advice.js'
import { done, phrase } from '../src/advice.text.js'
import { shape, ways } from '../src/clearance.js'
import { fit } from '../src/fit.js'
import { keepOut, rules, shifted } from '../src/moves.js'
import { compile } from '../src/plan/compile.js'
import { outline } from '../src/plan/furniture.js'
import { robotOf } from '../src/spec.js'
import { Vacuum } from '../src/vacuum.js'
import { GridWorld } from '../src/world.js'

const drawn = (name) => JSON.parse(readFileSync(new URL(`../plans/${name}.json`, import.meta.url)))

/** Asks about every tight place in a plan: [{ place, answer, ms, after }], where `after` is fit() again with the thing moved. */
function ask(plan, spec) {
  const made = compile(plan, spec),
    look = ({ flat, world, dock }) => {
      const w = new GridWorld(world, dock, spec)
      return fit(w, new Vacuum(w).home, flat)
    },
    now = look(made),
    advise = advisor(made, spec)
  return now.blocked.map((place) => {
    const t = performance.now(),
      answer = advise(place),
      ms = performance.now() - t
    if (answer.kind !== 'move') return { place, answer, ms }
    const next = structuredClone(plan),
      at = next.furniture[answer.piece].at
    next.furniture[answer.piece].at = [at[0] + answer.dx, at[1] + answer.dy]
    next.dock = made.dock
    const after = look(compile(next, spec))
    return { place, answer, ms, after, more: after.reached - now.reached }
  })
}

// One long room, and two cupboards in a row across it that leave a gap.
const row = (gap, more = {}) => ({
  name: 'One room',
  height: 2.6,
  rooms: [{ name: 'Living room', rects: [[0, 0, 5, 3]] }],
  openings: [],
  furniture: [
    { type: 'island', at: [3, (1.5 - gap / 2 + 0.06) / 2], size: [1.5 - gap / 2 - 0.06, 0.6], rot: 90 },
    { type: 'desk', at: [3, 1.5 + gap / 2 + 0.6], size: [1.2, 0.6], rot: 90, low: 'box', under: 0, ...more }
  ],
  dock: { at: [0.12, 1.5], heading: 0 }
})

test('30 cm between two things, and a robot that needs 34: exactly 4 cm', () => {
  const [{ place, answer, after }] = ask(row(0.3), robotOf(30, 9))
  assert.ok(Math.abs(place.gap - 0.3) < 1e-3)
  assert.equal(answer.kind, 'move')
  assert.equal(answer.piece, 1, 'the kitchen island stays where it is')
  assert.deepEqual([answer.dx, answer.dy], [0, 0.04])
  assert.equal(answer.cm, 4)
  assert.ok(Math.abs(answer.atLeast - 4) < 0.02)
  assert.ok(answer.sure)
  assert.deepEqual(after.blocked, [])
})

test('asked for room to spare it leaves some, and the bound stays what it is', () => {
  const spec = robotOf(30, 9),
    made = compile(row(0.3), spec),
    w = new GridWorld(made.world, made.dock, spec),
    [place] = fit(w, new Vacuum(w).home, made.flat).blocked,
    answer = advisor(made, spec)(place, 0.02)
  assert.equal(answer.cm, 6)
  assert.ok(Math.abs(answer.atLeast - 4) < 0.02)
})

test('walls and built-in things are not moved, and a chair does not get wider when it is', () => {
  const door = { ...row(0), furniture: [], rooms: [0, 4].map((x) => ({ name: 'Room', rects: [[x, 0, x + 4, 3]] })) }
  door.openings = [{ kind: 'door', at: [4, 1.5], w: 0.33 }]
  assert.deepEqual(
    ask(door, robotOf(34, 9.5)).map((a) => a.answer.kind),
    ['walls']
  )
  const built = row(0.3)
  built.furniture[1].type = 'counter'
  assert.equal(ask(built, robotOf(34, 9.5))[0].answer.kind, 'walls')
  // Under a chair there is room for the robot, but its legs stand 36 cm apart.
  const spec = robotOf(34, 9.5),
    under = { gap: 0.36, way: 0.36, at: [3, 1.29], deep: [3, 1.5], area: 0.3, things: [0, 0] },
    answer = advisor(
      compile({ ...row(0), furniture: [{ type: 'chair', at: [3, 1.5], size: [0.46, 0.46] }] }, spec),
      spec
    )(under)
  assert.equal(answer.kind, 'own')
  assert.ok(Math.abs(answer.atLeast - 2) < 1e-6)
})

test('where the dock itself is in the way, that is what it says', () => {
  // Between a kitchen island and the wall there are 44 cm. The dock stands at that wall and leaves 34 of them.
  const plan = {
      ...row(0),
      furniture: [{ type: 'island', at: [3.4, 1.28], size: [1, 2.44] }],
      dock: { at: [2.7, 2.88], heading: 270 }
    },
    [{ place, answer }] = ask(plan, robotOf(34, 9.5))
  assert.deepEqual(place.things, [0, 'dock'])
  assert.equal(answer.kind, 'dock')
})

test('nothing is pushed into a doorway, or to where a door swings', () => {
  // The door between two rooms opens into the left one, round a hinge at its upper end.
  const { flat, dock } = compile({
      ...row(0),
      rooms: [0, 4].map((x) => ({ name: 'Room', rects: [[x, 0, x + 4, 3]] })),
      openings: [{ kind: 'door', at: [4, 1.5], w: 0.9 }],
      furniture: [2.8, 5.2].map((x) => ({ type: 'plant', at: [x, 1.6] }))
    }),
    [left, right] = flat.furniture.map((f) => rules(f, [], keepOut(flat, dock)))
  assert.ok(left(-0.4, 0) && right(0.4, 0))
  assert.ok(
    !left(0.45, 0) && right(-0.45, 0),
    '75 cm from the door it is in the way of the leaf, and there is none on the right'
  )
  assert.ok(!left(1.1, 0) && !right(-1.1, 0), 'nobody gets through the door')

  const [wardrobe, armchair] = compile({
      ...row(0),
      furniture: [
        { type: 'wardrobe', at: [1.5, 0.36] },
        { type: 'armchair', at: [1.5, 1.7] }
      ]
    }).flat.furniture,
    free = { walls: [], areas: [] },
    push = rules(armchair, [wardrobe], free)
  assert.ok(push(0, -0.15) && !push(0, -0.25), 'somebody wants to open the wardrobe')
  assert.ok(!rules(wardrobe, [armchair], free)(0, 0.25))
})

test('in the drawn flats every answer keeps its word when the flat is built again', () => {
  let moves = 0
  for (const name of ['family', 'loft', 'studio', 'two-bedroom'])
    for (const size of [34, 45])
      for (const { place, answer, after, more, ms } of ask(drawn(name), robotOf(size, 9.5))) {
        const about = `${name}, ${size} cm, ${place.things}`
        assert.ok(ms < 8000, `${about}: ${Math.round(ms)} ms`) // under a second on a free computer
        if (answer.kind !== 'move') continue
        moves++
        assert.ok(answer.cm >= answer.atLeast - 0.01, about)
        assert.ok(Math.abs(more - (answer.gained - answer.lost)) < 0.05, `${about}: ${more} m², not ${answer.gained}`)
        assert.ok(
          !after.blocked.some(
            (b) => Math.hypot(b.at[0] - place.at[0], b.at[1] - place.at[1]) < 0.1 && b.area >= place.area
          ),
          `${about} is still closed`
        )
      }
  assert.ok(moves >= 4, `only ${moves} moves`)
})

test('what the pages show also works for the robot in the simulation', () => {
  const plan = drawn('family'),
    spec = robotOf(34, 9.5),
    look = (p) => {
      const { flat, world, dock } = compile(p, spec),
        w = new GridWorld(world, dock, spec),
        { home } = new Vacuum(w)
      return { ...fit(w, home, flat), driven: w.reach(home.x, home.y).reduce((a, b) => a + b, 0) }
    },
    now = look(plan),
    [place] = now.blocked,
    answer = consult(plan, spec)(place),
    after = look(shifted(plan, answer))
  assert.equal(answer.kind, 'move')
  assert.ok(answer.cm > answer.atLeast + 1.9, 'some room to spare')
  assert.equal(after.blocked.length, now.blocked.length - 1)
  assert.ok(after.driven > now.driven)
})

test('where there is no room for 2 cm to spare the pages leave less', () => {
  const spec = robotOf(30, 9),
    // So much room between the desk and the wall behind it. Things may touch, and one centimetre is not counted.
    behind = (free) => row(0.3, { at: [3, (1.65 + 2.94 - free) / 2], size: [2.94 - free - 1.65, 0.6] })
  assert.deepEqual(
    [0.08, 0.045, 0.035].map((free) => {
      const { flat, world, dock } = compile(behind(free), spec),
        w = new GridWorld(world, dock, spec),
        [place] = fit(w, new Vacuum(w).home, flat).blocked,
        { kind, cm } = consult(behind(free), spec)(place)
      return [kind, cm]
    }),
    [
      ['move', 6],
      ['move', 5],
      ['move', 4]
    ]
  )
})

test('advice in words: from where one stands, with a bound that is rounded down and only shown when it is proven', () => {
  const move = { kind: 'move', dx: -0.1, dy: 0, cm: 10, gained: 3.31, lost: 0.04, atLeast: 8.97, sure: true },
    say = (advice, lang, quarter) =>
      phrase(advice, {
        type: 'bookshelf',
        lang,
        quarter,
        number: (v, d) => v.toFixed(d).replace('.', lang === 'pl' ? ',' : '.')
      })
  assert.deepEqual(say(move, 'en', 0), {
    text: 'Move the bookshelf 10\u00a0cm to the left',
    gain: '+3.3\u00a0m²',
    bound: 'Less than 8\u00a0cm cannot work',
    angle: 180
  })
  assert.deepEqual(say(move, 'pl', 0), {
    text: 'Przesuń regał o 10\u00a0cm w lewo',
    gain: '+3,3\u00a0m²',
    bound: 'Mniej niż 8\u00a0cm nie wystarczy',
    angle: 180
  })
  assert.match(say(move, 'en', 2).text, /to the right$/)
  assert.match(say({ ...move, dx: 0, dy: 0.1 }, 'en', null).text, /down the plan$/)
  assert.equal(say({ ...move, sure: false }, 'en', 0).bound, '')
  assert.equal(say({ ...move, atLeast: 0.9 }, 'en', 0).bound, '')
  assert.equal(done(move, { type: 'sofa', lang: 'pl', quarter: 0 }), 'Przesunięto kanapę o 10\u00a0cm w lewo.')
  for (const kind of ['own', 'dock', 'walls', 'none'])
    for (const lang of ['en', 'pl']) assert.match(say({ kind }, lang, 0).text, /\.$/)
})

// ---------- the lemma in docs/smallest-shift.md ----------

const H = 1.5, // half a room
  CELL = 0.05,
  N = Math.ceil((2 * H + 0.01) / CELL),
  GRID = { x0: -H - 0.0025, y0: -H - 0.0025, nx: N, ny: N, cell: CELL }

function dice(seed) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return (a = 0, b = 1) => a + (b - a) * next()
}
const box = (x, y, w, h, rot = 0) => outline({ at: [x, y], size: [w, h], rot })

/** A room, often with a wall and a door across it, and three to eight things: boxes, slanted ones, round ones, things on four legs. */
function scene(rnd) {
  const walls = [
      [0, -H - 0.05, 2 * H + 0.2, 0.1],
      [0, H + 0.05, 2 * H + 0.2, 0.1],
      [-H - 0.05, 0, 0.1, 2 * H],
      [H + 0.05, 0, 0.1, 2 * H]
    ],
    door = rnd(-0.9, 0.9),
    wide = rnd(0.3, 1.1)
  if (rnd() < 0.7) {
    const [a, b] = [door - wide / 2, door + wide / 2]
    walls.push([(a - H) / 2, 0, a + H, 0.1], [(b + H) / 2, 0, H - b, 0.1])
  }
  const things = Array.from({ length: Math.floor(rnd(3, 9)) }, (_, i) => {
    const [x, y] = rnd() < 0.5 ? [door + rnd(-0.6, 0.6), rnd(-0.5, 0.5)] : [rnd(-1.3, 1.3), rnd(-1.3, 1.3)],
      turn = rnd() < 0.4 ? 0 : rnd(0, 180),
      kind = rnd()
    if (kind < 0.5) return [shape(i, box(x, y, rnd(0.2, 1.2), rnd(0.2, 0.8), turn))]
    if (kind < 0.75) return [shape(i, [[x, y]], rnd(0.03, 0.3))]
    return box(x, y, rnd(0.35, 1.2), rnd(0.35, 0.8), turn).map((p) => shape(i, [p], 0.02))
  })
  return { walls: walls.map((b) => shape('wall', box(...b))), things }
}

/** Moves a thing by x, y after turning it, and says how far the point went that went furthest. */
function pushed(parts, x, y, turn) {
  const all = parts.flatMap((b) => b.poly),
    mid = [0, 1].map((k) => all.reduce((s, p) => s + p[k], 0) / all.length),
    [c, s] = [Math.cos(turn), Math.sin(turn)]
  let far = 0
  const next = parts.map((b) =>
    shape(
      b.who,
      b.poly.map(([px, py]) => {
        const [u, v] = [px - mid[0], py - mid[1]],
          q = [mid[0] + u * c - v * s + x, mid[1] + u * s + v * c + y]
        far = Math.max(far, Math.hypot(q[0] - px, q[1] - py))
        return q
      }),
      b.r
    )
  )
  return { next, far }
}

test('no moves that are shorter than the bound altogether ever open a gap, in 10,000 tries', () => {
  // CASES=200000 node --test test/advice.test.js tries longer.
  const wanted = +process.env.CASES || 10000,
    rnd = dice(+process.env.SEED || 7),
    seen = { cases: 0, turned: 0, wider: 0, closest: 0 }
  while (seen.cases < wanted) {
    const { walls, things } = scene(rnd),
      look = (l, from) => ways(GRID, [...walls, ...l.flat()], [{ at: from, width: Infinity }]),
      { clear } = look(things, 0),
      roomy = [...clear.keys()].filter((c) => clear[c] > 0.12)
    if (roomy.length < 20) continue
    const from = roomy[Math.floor(rnd(0, roomy.length))],
      now = look(things, from),
      shut = roomy.filter((c) => {
        const way = now.way[now.of[c]]
        // Gaps below 3 cm fall through a grid this coarse. No robot cares.
        return way > 0.03 && way < 2 * Math.min(clear[from], clear[c]) - 0.02
      })
    if (!shut.length) continue
    const goal = shut[Math.floor(rnd(0, shut.length))],
      w = now.way[now.of[goal]],
      most = 2 * Math.min(clear[from], clear[goal]),
      need = w + (most - w) * (rnd() < 0.5 ? 1 : rnd(0.1, 1)),
      gate = now.gates[now.by[now.of[goal]]],
      sides = [gate.a, gate.b].map((b) => b.who).filter((who) => who !== 'wall')
    for (let k = 0; k < 8; k++) {
      // Most tries pull the two sides of the gap apart, straight or a little aside; the others push up to three things anywhere.
      const budget = (need - w) * (rnd() < 0.7 ? 0.999 : rnd(0.3, 1)),
        pull = sides.length > 0 && rnd() < 0.6,
        movers = pull
          ? [...new Set(sides)]
          : Array.from({ length: Math.floor(rnd(1, 4)) }, () => Math.floor(rnd(0, things.length))),
        parts = movers.map(() => rnd()),
        sum = parts.reduce((a, b) => a + b, 0),
        apart = Math.atan2(gate.to[1] - gate.from[1], gate.to[0] - gate.from[0]),
        turns = rnd() < 0.3,
        next = things.slice()
      let spent = 0
      movers.forEach((i, m) => {
        if (next[i] !== things[i]) return
        const far = (budget * parts[m]) / sum,
          a = pull ? apart + (gate.a.who === i ? Math.PI : 0) + (rnd() < 0.5 ? 0 : rnd(-0.6, 0.6)) : rnd(0, 2 * Math.PI)
        // A thing that turns goes less far, so that its corners stay within what is allowed.
        let turn = turns ? rnd(-0.5, 0.5) : 0,
          go = far,
          p = pushed(things[i], Math.cos(a) * go, Math.sin(a) * go, turn)
        for (let n = 0; n < 60 && p.far > far + 1e-9; n++) {
          turn *= 0.7
          go = turn && n < 40 ? far * rnd(0, 1) : far
          if (n >= 40) turn = 0
          p = pushed(things[i], Math.cos(a) * go, Math.sin(a) * go, turn)
        }
        if (turn) seen.turned++
        next[i] = p.next
        spent += p.far
      })
      const then = look(next, from),
        way = Math.min(then.way[then.of[goal]], 2 * then.clear[from], 2 * then.clear[goal])
      seen.cases++
      assert.ok(spent < need - w)
      assert.ok(
        way < need,
        `${(way * 100).toFixed(2)} cm after moves of ${(spent * 100).toFixed(2)}, from ${(w * 100).toFixed(2)}`
      )
      if (way > w + 1e-4) {
        seen.wider++
        seen.closest = Math.max(seen.closest, (way - w) / spent)
      }
    }
  }
  if (process.env.CASES) console.log(seen)
  assert.ok(seen.wider > wanted / 4 && seen.turned > wanted / 20, 'the tries are worth something')
  assert.ok(seen.closest > 0.99 && seen.closest < 1.0001, `a gap grows by at most what is moved: ${seen.closest}`)
})
