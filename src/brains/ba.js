// BA*: lanes until the robot has boxed itself in, then the shortest way to the nearest place where it left something out.
//
//   H. H. Viet, V.-H. Dang, M. N. U. Laskar, T. Chung: BA*: an online complete coverage algorithm for cleaning robots.
//   Applied Intelligence 39 (2013), 217-235. doi 10.1007/s10489-012-0406-4
//
// As there: the floor is a board of tiles, drawn while the robot goes. A fixed order of directions makes the lanes. Cleaned tiles with
// free ones beside them are the backtracking points; once no direction is left, A* leads to the nearest, and with none left it is done.
// Not as there: a tile is as wide as the brush, less a little, and not as the robot. Flats are not built in tiles, so a tile counts as
// free if the robot fits anywhere in it, and it stands as near to the middle as it can. And goTo() does the A*, on the robot's finer map.
// We know the paper by its abstract and by what later ones say of it, so smaller things may differ as well.
const SIDES = [
  [1, 0], // north: straight out of the dock
  [-1, 0], // south
  [0, 1], // east
  [0, -1] // west
]

export default function* ba(robot) {
  // The board begins a little way out: a dock may stand where there is no room for a tile, or none that a poor map would show.
  yield* robot.forward(0.4)
  const size = robot.brush - 0.03,
    start = robot.point(0),
    [x, y] = start,
    [nx, ny] = robot.point(1),
    [ex, ey] = robot.point(0, 1),
    done = new Map(), // tiles it has cleaned, each with the place where it stood
    tries = new Map(), // tiles it did not get to, and how often
    cut = new Set(), // cleaned ones to which there is no way back
    shut = new Set() // from which tile to which it has found the way blocked
  const near = (name, [n, e]) => {
    const [a, b] = name.split(' ')
    return `${+a + n} ${+b + e}`
  }
  const middle = (name) => {
    const [n, e] = name.split(' ')
    return [x + (n * (nx - x) + e * (ex - x)) * size, y + (n * (ny - y) + e * (ey - y)) * size]
  }
  const stand = (name) => done.get(name) ?? robot.stand(middle(name), size / 2)
  const free = (name) => !done.has(name) && !(tries.get(name) > 1) && stand(name)
  // How to drive from one tile to the next: straight, or by a place in between where the gap is. Null if it cannot.
  const step = (from, to) => {
    const a = stand(from),
      b = stand(to)
    if (robot.clear(a, b)) return [b]
    const gap = robot.stand([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], size / 2)
    return gap && robot.clear(a, gap) && robot.clear(gap, b) ? [gap, b] : null
  }
  const open = (name, side) => {
    const next = near(name, side)
    return !shut.has(`${name} ${next}`) && free(next) && step(name, next)
  }
  // The first direction in which there is a free tile next to this one.
  const first = (name) => SIDES.find((side) => open(name, side))
  // From close by it can tell what is blocked, and that is final. A map moves by a few millimetres all the time, and a tile that
  // the robot just fits in or just does not would call it back again and again.
  const settle = (name) => {
    for (const side of SIDES) {
      const next = near(name, side)
      if (!done.has(next) && robot.seen(middle(next)) && !open(name, side)) shut.add(`${name} ${next}`)
    }
  }

  // Of the cleaned tiles with a free one beside them, the nearest by way. A corner of what is left is a better place to begin than the
  // middle of it, so those come first.
  const backtrack = (from) => {
    const way = [from],
      seen = new Set(way)
    let second = null
    for (const name of way) {
      const side = !cut.has(name) && first(name)
      if (side) {
        const [n, e] = side,
          ends = [1, -1].some((k) => !free(near(name, [n + k * e, e + k * n])))
        if (ends) return name
        second ??= name
      }
      for (const s of SIDES) {
        const next = near(name, s)
        if (!done.has(next) || seen.has(next)) continue
        seen.add(next)
        way.push(next)
      }
    }
    return second
  }

  // When no step leads any further, tiles that were cleaned in passing count as well: perhaps one leads on from there.
  const passed = () => {
    const before = done.size
    for (const name of done.keys())
      for (const side of SIDES) {
        const next = near(name, side),
          spot = free(next)
        if (spot && robot.cleaned(spot)) done.set(next, spot)
      }
    return done.size > before
  }
  // And then the nearest free tile beside a cleaned one: there may be a way round, or the map has changed its mind.
  const beyond = () => {
    let best = null,
      least = Infinity
    for (const name of done.keys())
      for (const side of SIDES) {
        const next = near(name, side),
          spot = free(next),
          d = spot ? Math.hypot(spot[0] - robot.x, spot[1] - robot.y) : Infinity
        if (d >= least) continue
        least = d
        best = next
      }
    return best
  }

  let here = '0 0'
  done.set(here, start)
  while (true) {
    const side = first(here)
    if (!side) {
      const to = backtrack(here)
      if (!to) {
        if (passed()) continue
        const next = beyond(),
          spot = next && stand(next)
        if (!next) break
        if (yield* robot.goTo(spot)) done.set((here = next), spot)
        else tries.set(next, 2)
        continue
      }
      if (yield* robot.goTo(done.get(to))) here = to
      else cut.add(to)
      continue
    }
    // As far as this direction stays the first one.
    const lane = [],
      way = []
    for (let at = here; first(at) === side; at = lane.at(-1)) {
      const next = near(at, side)
      way.push(...step(at, next))
      done.set(next, stand(next))
      lane.push(next)
    }
    let got = lane.length - 1
    if (!(yield* robot.follow(way))) {
      // Something was in the way. What lies beyond is still to do.
      got = lane.findLastIndex((name) => Math.hypot(robot.x - stand(name)[0], robot.y - stand(name)[1]) < size / 2)
      const left = lane.slice(got + 1)
      for (const name of left) done.delete(name)
      if (left.length) tries.set(left[0], (tries.get(left[0]) ?? 0) + 1)
    }
    for (const name of [here, ...lane.slice(0, got + 1)]) settle(name)
    here = lane[got] ?? here
  }
  yield* robot.dock()
}
