// Spiral-STC: the robot grows a tree over the floor as it goes and drives once around it, always along its right side. That gives spirals.
//
//   Y. Gabriely, E. Rimon: Spiral-STC: an on-line coverage algorithm of grid environments by a mobile robot. ICRA 2002, 954-960.
//   Y. Gabriely, E. Rimon: Competitive on-line coverage of grid environments by a mobile robot. Computational Geometry 24 (2003), 197-224.
//
// As there: the floor is a board of squares as wide as the tool, and the tree joins blocks of two by two. No way is longer than n + m
// steps, for n squares of which m lie on the edge, and no robot that sees the flat for the first time can promise better than twice the
// shortest way. around() is the algorithm by itself, and test/baselines.test.js counts its steps. Blocks with something in them are
// cleaned square by square, as in the paper's full version.
// Not as there: a square counts as free if the robot fits anywhere in it, and it stands as near to the middle as it can.
// We know both papers by their abstracts and by programs that follow them, so how a half blocked block is crossed is our own reading.

const WAYS = [
    [1, 0],
    [0, -1],
    [-1, 0],
    [0, 1]
  ], // anticlockwise: right, up, left, down
  // The square of a block at which it leaves in each direction, if it keeps to the right. It comes back by the next one.
  PARTS = [
    [1, 1],
    [1, 0],
    [0, 0],
    [0, 1]
  ]

/**
 * The way, step by step, from a square past every other one it can get to, and back.
 * @param open   (a, b): can the robot step from square a to square b beside it? It is asked only about squares next to where the way has
 *   got to. If it answers null, the next step is a null as well: come here first, look, and then you will be asked once more
 * @param start  [i, j]
 */
export function* around(open, start) {
  const been = new Set(),
    passed = new Set() // A map can change its mind. Where there was a way once, the robot counts on it for the way back.
  function* may(a, b) {
    const name = `${a} ${b}`
    if (passed.has(name)) return true
    let yes = open(a, b)
    if (yes === null) {
      yield null
      yes = open(a, b)
    }
    if (yes) passed.add(name).add(`${b} ${a}`)
    return !!yes
  }

  // Goes round the block that `at` belongs to, and round all that grows out of it. `back` is the direction it came from and `home` the
  // squares there.
  function* round(at, back, home) {
    const corner = ([i, j]) => PARTS.findIndex(([a, b]) => a === (i & 1) && b === (j & 1)),
      square = (k) => PARTS[k % 4].map((p, axis) => (at[axis] & ~1) + p),
      first = corner(at),
      next = [], // can it get from each of the four to the next one?
      own = new Set([first]), // those of the four that hang together
      seen = new Set([first])
    for (let k = 0; k < 4; k++) next[k] = yield* may(square(k), square(k + 1))
    for (const q of own) {
      if (next[q]) own.add((q + 1) % 4)
      if (next[(q + 3) % 4]) own.add((q + 3) % 4)
    }
    const names = new Set([...own].map((q) => square(q).join()))
    for (const name of names) been.add(name)

    // To another of its squares: onwards if there is a way, or else back round.
    function* go(to) {
      const from = corner(at),
        steps = (to - from + 4) % 4,
        onwards = [0, 1, 2, 3].slice(0, steps).every((s) => next[(from + s) % 4])
      for (let k = 1; k <= (onwards ? steps : 4 - steps); k++) {
        const q = (from + (onwards ? k : 4 - k)) % 4
        seen.add(q)
        yield (at = square(q))
      }
    }
    // Over into the block beside it, if that is one of the squares `fits` likes: on the right if there is room, or else on the left.
    function* over(d, fits) {
      for (const q of [d, (d + 1) % 4]) {
        const from = square(q),
          to = [from[0] + WAYS[d][0], from[1] + WAYS[d][1]]
        if (!own.has(q) || !fits(to.join()) || !(yield* may(from, to))) continue
        yield* go(q)
        yield to
        return to
      }
    }

    for (let k = 0; k < 4; k++) {
      const d = ((back === null ? first : back + 1) + k) % 4
      if (own.has(d) && !seen.has(d)) yield* go(d)
      if (d === back) return yield* over(back, (name) => home.has(name))
      for (let to; (to = yield* over(d, (name) => !been.has(name)));) at = yield* round(to, (d + 2) % 4, names)
    }
    yield* go(first)
  }

  yield* round(start, null, null)
}

export default function* stc(robot) {
  const size = robot.brush - 0.03,
    [x, y] = robot.home,
    [ax, ay] = robot.point(1), // straight out of the dock is up
    [bx, by] = robot.point(0, 1),
    places = new Map([['0,0', robot.home]]) // squares it knows to be free, and where to stand in them
  const middle = ([i, j]) => [x + (i * (bx - x) - j * (ax - x)) * size, y + (i * (by - y) - j * (ay - y)) * size]
  const stand = (square) => {
    const name = square.join()
    if (!places.has(name)) {
      const spot = robot.stand(middle(square), size / 2)
      if (!spot) return null
      places.set(name, spot)
    }
    return places.get(name)
  }
  // The laser does not see round corners. On the way from a to b, is there floor it does not know, and nothing before that?
  const dark = (a, b) => {
    const [ax, ay] = places.get(a.join()) ?? middle(a),
      [bx, by] = middle(b)
    for (let k = 1; k <= 6; k++) {
      const there = robot.seen(ax + ((bx - ax) * k) / 6, ay + ((by - ay) * k) / 6)
      if (there !== 'free') return !there
    }
    return false
  }
  // How to drive from one square to the next: straight, or by a place in between where the gap is. Null if it cannot.
  const step = (from, to) => {
    const a = stand(from),
      b = stand(to)
    if (!a || !b) return null
    if (robot.clear(a, b)) return [b]
    const gap = robot.stand([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], size / 2)
    return gap && robot.clear(a, gap) && robot.clear(gap, b) ? [gap, b] : null
  }
  const open = (a, b) => (step(a, b) ? true : dark(a, b) ? null : false)

  let way = [], // squares in a straight line, to be driven in one go
    last = [0, 0],
    was
  const drive = function* () {
    if (way.length && !(yield* robot.follow(way))) yield* robot.goTo(way.at(-1))
    way = []
  }
  for (const square of around(open, last)) {
    const turn = square && `${square[0] - last[0]},${square[1] - last[1]}`
    if (turn !== was || way.length === 8) yield* drive()
    if (!square) continue
    way.push(...(step(last, square) ?? [stand(square)]))
    was = turn
    last = square
  }
  yield* drive()
  yield* robot.dock()
}
