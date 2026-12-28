// E3: how little does one have to move? Looks for floor that a robot cannot get to because two things stand too close together, in other
// people's houses, asks flatbot for the shortest move that opens the way, and holds it against the least that can be enough. That bound
// itself is attacked in bound.js, and repairs.js sets the only published repairs we know of beside it.
import { LARGEST, MARGIN, bodies, exits, off, ways } from '../src/clearance.js'
import { advisor } from '../src/advice.js'
import { fit } from '../src/fit.js'
import { FIXED, keepOut, rules } from '../src/moves.js'
import { outline } from '../src/plan/furniture.js'
import { floor, passes } from '../src/profile.js'
import { robotOf } from '../src/spec.js'
import { random } from '../src/vacuum.js'
import { GridWorld } from '../src/world.js'
import { tryBound } from './bound.js'
import { seedOf } from './errors.js'
import { diagonal, movedMap, maps } from './figures.js'
import { homeBy, unfit } from './homes/index.js'
import { docked, gridOf, worldOf } from './homes/flat.js'
import { boxed } from './homes/procthor.js'
import { DISC, USUAL, repair, repaired } from './repairs.js'
import { bootstrap, interval, mean, median, quantile } from './stats.js'
import { between, fixed, table } from './tables.js'
import { bring } from './worlds.js'

export const title = 'E3. The smallest shift'
const HEIGHT = 9.5, // centimetres, the usual robot
  CHUNK = 10, // houses in one job
  REPAIRS = 47, // houses with a published repair
  LONGEST = 0.6, // metres: no move of the advice goes further either
  COARSE = 0.05, // metres. Widths are exact on any grid, as long as the way itself is wider than its squares
  FINER = 0.02, // metres, to look at a suspect again
  HAIR = 1e-5,
  SLACK = 0.2, // centimetres that rounding may cost
  STEER = 0.012 // metres that flatbot needs on either side when there is no other way

// flatbot's geometry knows robots up to a certain width and says nothing about wider ones.
const fits = (size) => size <= LARGEST + 1e-9

export const jobs = ({ set, houses, sizes, shapes = ['legs'], tries, squares, cases }) => [
  ...shapes.flatMap((shapes) =>
    Array.from({ length: Math.ceil(houses / CHUNK) }, (_, k) => ({
      what: `${set}-${shapes}`,
      set,
      shapes,
      sizes,
      tries,
      squares,
      from: k * CHUNK,
      to: Math.min(houses, (k + 1) * CHUNK)
    }))
  ),
  // Those are test houses whatever the others are: nobody has published repairs of the ones set aside.
  ...(houses
    ? Array.from({ length: Math.ceil(REPAIRS / CHUNK) }, (_, k) => ({
        what: 'repairs',
        from: k * CHUNK,
        to: (k + 1) * CHUNK,
        tries
      }))
    : []),
  ...[false, true].flatMap((turning) =>
    Array.from({ length: Math.ceil(cases / 250) }, (_, k) => ({
      what: 'bound',
      turning,
      cases: Math.min(250, cases - k * 250),
      seed: k + 1
    }))
  )
]

/** The houses come from the network the first time. */
export const missing = ({ set, houses }) =>
  houses
    ? bring(set).then(
        () => null,
        (e) => e.message
      )
    : null

export async function work(job) {
  if (job.what === 'bound') return { ...job, ...tryBound(job) }
  if (job.what === 'repairs') {
    const list = []
    for (const house of (await repaired()).slice(job.from, job.to)) list.push(await repair(house, job.tries))
    return { ...job, list }
  }
  const homes = []
  let best = null
  for (let i = job.from; i < job.to; i++) {
    const name = `${job.set}:${i}`,
      // Whether these houses may be opened at all has been decided in run.mjs.
      home = await homeBy(name, { final: true }).catch((e) =>
        /There is no house/.test(e.message) ? null : Promise.reject(e)
      )
    if (!home) break
    const why = unfit(home)
    if (why) {
      homes.push({ home: name, why })
      continue
    }
    const flat = docked(job.shapes === 'boxes' ? boxed(home.flat) : home.flat)
    for (const size of job.sizes) {
      if (!fits(size)) continue
      const { row, example } = ask(flat, size, job.tries, seedOf(name, size))
      if (job.squares) row.squares = onSquares(flat, size)
      homes.push({ home: name, size, ...row })
      if (example && (!best || example.gained > best.gained)) best = { home: name, size, ...example }
    }
  }
  return { ...job, homes, best: best && { ...best, ...picture(best) } }
}

const startOf = ({ at: [x, y], size, heading }, radius) => {
  const a = (heading * Math.PI) / 180,
    d = size[1] / 2 + radius + 0.015
  return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, th: a }
}

/** Every pocket of one flat for one size of robot, and what opens it. */
export function ask(flat, size, tries, seed) {
  const spec = robotOf(size * 100, HEIGHT),
    world = worldOf(flat, spec),
    { need, open, blocked, stuck } = fit(world, startOf(flat.dock, spec.radius), flat),
    advise = advisor({ flat, world: gridOf(flat, spec), dock: flat.dock }, spec),
    list = bodies(flat, spec.height, flat.dock),
    out = exitsOf(flat, list),
    keep = keepOut(flat, flat.dock),
    opens = (l, p, cell) => widthTo(p, l, out, world, cell) >= need - HAIR,
    // The bound asks for room at both ends of the way before a thing is moved, and the robot needs it there afterwards.
    stands = (l, ...spots) => spots.every(([x, y]) => l.every((b) => off(b, x, y) >= need / 2 - HAIR)),
    begin = [out.x, out.y]
  let example = null
  const pockets = blocked.map((p) => {
    const { kind, piece, cm, dx, dy, gained, lost, atLeast, sure } = advise(p),
      row = {
        area: p.area,
        gap: p.gap,
        atLeast, // by the widest way in there is, which may be wider than the gap that has most floor behind it
        kind,
        cm: cm ?? null,
        what: piece === undefined ? null : flat.furniture[piece].type,
        between: p.things.map((t) => (typeof t === 'number' ? flat.furniture[t].type : t)),
        gained: gained ?? null,
        lost: lost ?? null,
        drives: kind === 'move' ? getsTo(shifted(flat, piece, dx, dy), spec, p.deep) : null,
        sure: sure ?? null
      }
    if (kind === 'move' && cm <= 15 && gained >= 1 && !(example?.gained >= gained))
      example = { flat, spec, pocket: p, piece, dx, dy, cm, atLeast, gained }
    if (!tries) return row
    // To compare with: taking a thing away altogether, and pushing those that help around at random, as far as a home allows it.
    const helps = flat.furniture.flatMap((f, i) =>
        !FIXED.has(f.type) &&
        list.some((b) => b.who === i) &&
        opens(
          list.filter((b) => b.who !== i),
          p.deep
        )
          ? [i]
          : []
      ),
      allowed = new Map(
        helps.map((i) => [
          i,
          rules(
            flat.furniture[i],
            flat.furniture.filter((_, k) => k !== i),
            keep
          )
        ])
      ),
      u = random(seed),
      sound = stands(list, begin, p.deep)
    let least = null
    for (let k = 0, draws = 0; helps.length && k < tries && draws < 100 * tries; draws++) {
      const i = helps[Math.floor(u() * helps.length)],
        a = 2 * Math.PI * u(),
        l = LONGEST * u(),
        d = [Math.cos(a) * l, Math.sin(a) * l]
      if ((least !== null && l >= least) || !allowed.get(i)(...d)) continue
      k++
      const pushed = list.map((b) => (b.who === i ? by(b, ...d) : b))
      if (!stands(pushed, p.deep) || (sound && !stands(pushed, begin)) || !opens(pushed, p.deep)) continue
      // Less than the bound allows? Then it has to be so on finer squares too.
      if (100 * l < atLeast - SLACK && !opens(pushed, p.deep, FINER)) continue
      least = l
    }
    return { ...row, sound, removable: helps.length > 0, byChance: least === null ? null : 100 * least }
  })
  return { row: { open, stuck, pockets }, example }
}

// The robots here drive on squares of 2 cm, which may shut a gap that is wide enough by a hair. But they also make do with less room to steer.
function getsTo(flat, spec, [x, y]) {
  const less = { ...spec, radius: spec.radius - MARGIN + STEER },
    world = new GridWorld({ ...gridOf(flat, spec), shapes: null }, flat.dock, less),
    home = startOf(flat.dock, spec.radius),
    { x0, y0, nx, cell } = world
  return world.reach(home.x, home.y)[Math.floor((y - y0) / cell) * nx + Math.floor((x - x0) / cell)] === 1
}

/** The pockets of a robot that only knows squares of 2 cm: how much does the exact geometry matter? */
function onSquares(flat, size) {
  const spec = robotOf(size * 100, HEIGHT),
    { blocked } = fit(worldOf(flat, spec), startOf(flat.dock, spec.radius))
  return { pockets: blocked.length, area: blocked.reduce((s, p) => s + p.area, 0) }
}

const by = (b, dx, dy) => ({
  ...b,
  poly: b.poly.map(([x, y]) => [x + dx, y + dy]),
  box: [b.box[0] + dx, b.box[1] + dy, b.box[2] + dx, b.box[3] + dy]
})
// Where a robot that has left its dock starts from: the roomiest spot in front of it.
function exitsOf({ dock }, list) {
  const spots = Array.from({ length: 12 }, (_, k) => startOf(dock, 0.17 + 0.05 * k)),
    room = (p) => Math.min(...list.map((b) => off(b, p.x, p.y)))
  return spots.reduce((a, b) => (room(b) > room(a) ? b : a))
}
/** How wide the best way is from one spot to another between these things: the narrowest gap on it. */
export function widthTo([x, y], list, from, { x0, y0, nx, ny, cell }, side = COARSE) {
  const grid = { x0, y0, nx: Math.ceil((nx * cell) / side), ny: Math.ceil((ny * cell) / side), cell: side },
    at = (x, y) => Math.floor((y - y0) / side) * grid.nx + Math.floor((x - x0) / side),
    w = ways(grid, list, [{ at: at(from.x, from.y), out: Infinity, width: Infinity }])
  return w.way[w.of[at(x, y)]]
}

const shifted = (flat, piece, dx, dy) => ({
  ...flat,
  furniture: flat.furniture.map((f, i) => (i === piece ? { ...f, at: [f.at[0] + dx, f.at[1] + dy] } : f))
})

/** One move, before and after. */
function picture({ flat, spec, pocket, piece, dx, dy }) {
  const show = (flat, arrow) => {
    const world = worldOf(flat, spec),
      home = startOf(flat.dock, spec.radius),
      list = bodies(flat, spec.height, flat.dock),
      wide = 2 * spec.radius,
      size = floor(ways(world, list, exits(world, list, flat.dock, home)), {
        inset: spec.radius - spec.brush,
        least: wide - 0.001
      })
    return movedMap({
      world,
      reached: (c) => world.room[c] >= 0 && !world.solid[c] && passes(size[c], wide),
      pocket: fit(world, home, flat).mask,
      piece: outline(flat.furniture[piece]),
      arrow
    })
  }
  return {
    flat: undefined,
    spec: undefined,
    pocket: pocket.area,
    piece: flat.furniture[piece].type,
    maps: [show(flat, [dx, dy]), show(shifted(flat, piece, dx, dy))]
  }
}

const pc = (v, digits = 0) => fixed(v === null || v === undefined ? null : 100 * v, digits),
  span = (interval, digits = 0) => (interval ? between(interval, digits) : ''),
  MARKS = [
    { kind: 'a', shape: 'round' },
    { kind: 'b', shape: 'square' },
    { kind: 'c', shape: 'diamond' },
    { kind: 'z', shape: 'tip' }
  ],
  // None of these looks like a size of robot.
  THEIRS = { kind: 'z', shape: 'square' },
  HERE = { kind: 'c', shape: 'tip' }

/** What the attacks on the bound came to: in random rooms, and wherever something was moved in a house. */
function theBound(rows, slack) {
  const attacks = (turning) => {
      const own = rows.filter((r) => r.what === 'bound' && !!r.turning === turning),
        sum = (key) => own.reduce((s, r) => s + r[key], 0)
      return {
        cases: sum('cases'),
        opened: sum('opened'),
        broken: sum('broken'),
        tightest: Math.max(0, ...own.map((r) => r.tightest)),
        against: own.flatMap((r) => r.against)
      }
    },
    slides = attacks(false),
    turns = attacks(true),
    // Pushes at random do not know the bound, and neither does the search in repairs.js. The advice never looks at anything shorter.
    tried = rows.flatMap((r) => [
      ...(r.list ?? [])
        .filter((h) => h.sound)
        .map((h) => ({ home: `procthor:${h.house}`, size: DISC, cm: h.cm, atLeast: h.atLeast })),
      ...(r.homes ?? []).flatMap(({ home, size, pockets = [] }) =>
        pockets.filter((p) => p.byChance && p.sound).map((p) => ({ home, size, cm: p.byChance, atLeast: p.atLeast }))
      )
    ]),
    short = tried.filter((p) => p.cm < p.atLeast - 100 * slack),
    against = [...slides.against, ...turns.against, ...short]
  return {
    data: { slides, turns, houses: { opened: tried.length, broken: short.length, against: short } },
    H6: {
      value: against.length,
      holds: !against.length && slides.opened + turns.opened > 0,
      note: `Cases under the bound, of ${slides.opened + turns.opened} in random rooms and ${tried.length} in houses.`
    },
    text: [
      'The bound says: for a way of width w to let a robot of width D through, the two longest shifts have to add up to D - w, however many things are moved; a single one has to be that long itself. A shift is as long as the way of the point that goes furthest. Tried on random rooms with one to five things moved at once, half of the time with the two sides of the narrowest gap pushed apart. In every case the program checks that the robot had room at both ends of its way before and has it after.',
      table(
        [
          'Things',
          'Rooms',
          'A wider robot got through',
          'Under the bound',
          'Most of the two shifts turned into width, %'
        ],
        [
          ['only slide', slides],
          ['turn as well', turns]
        ].map(([name, a]) => [name, a.cases, a.opened, a.broken, pc(a.tightest, 1)])
      ),
      ...(tried.length
        ? [
            `In houses, single shifts that did not know the bound opened ${tried.length} ways, ${short.length} of them with less than it allows.`
          ]
        : []),
      ...(against.length
        ? [
            'By the protocol the claim is withdrawn. These are the cases against it, all lengths in metres unless they are called cm:',
            '```json\n' + JSON.stringify(against) + '\n```'
          ]
        : [])
    ]
  }
}

/** The published repairs beside the least that could have been enough. */
function theRepairs(rows, near) {
  const parts = rows.filter((r) => r.what === 'repairs'),
    all = parts.flatMap((r) => r.list),
    shut = all.filter((h) => !h.open),
    list = shut.filter((h) => h.atLeast !== null),
    line = (name, of) => {
      const cm = list.map((h) => of(h) ?? Infinity),
        found = cm.filter((v) => v < Infinity)
      return {
        name,
        found: found.length,
        median: median(cm),
        interval: interval(bootstrap(cm, median)),
        close: list.filter((h, k) => cm[k] - h.atLeast <= 100 * near + 1e-6).length / list.length
      }
    }
  if (!list.length) return null
  const lines = [
    { ...line('the least that can be enough', (h) => h.atLeast), close: null },
    line('the shortest single shift found here', (h) => h.cm),
    line(`the shortest of ${parts[0].tries} random ones, none over ${USUAL} cm`, (h) => h.byChance),
    line('published: a place that works', (h) => h.theirs)
  ]
  return {
    data: { houses: all.length, open: all.length - shut.length, noStart: shut.length - list.length, lines },
    dots: list
      .filter((h) => h.cm !== null)
      .flatMap((h) => [
        {
          x: h.atLeast,
          y: h.theirs,
          ...THEIRS,
          name: `house ${h.house}, published: ${fixed(h.theirs)} cm`
        },
        { x: h.atLeast, y: h.cm, ...HERE, name: `house ${h.house}, here: ${fixed(h.cm)} cm` }
      ]),
    text: [
      `Sokienah et al. (2026) moved one thing in each of ${all.length} ProcTHOR test houses until a disc of ${100 * DISC} cm got into every kind of room, on squares of 2 cm. The same houses, disc and rules for where a thing may stand, measured between the shapes: ${all.length - shut.length} of them ${all.length - shut.length === 1 ? 'is' : 'are'} open without any shift${shut.length > list.length ? `, and in ${shut.length - list.length} the disc has no place to start from, so that the bound says nothing` : ''}. The other ${list.length}, in cm:`,
      table(
        ['One shift', 'Houses', 'Median', '95 % interval', `At most ${100 * near} cm over the least, %`],
        lines.map((l) => [l.name, l.found, fixed(l.median), span(l.interval, 1), pc(l.close)])
      ),
      'Theirs is a feasibility search, in their words limited to selected objects, grid positions and orientations (sections 2.6 and 4.3): it takes the things nearest to a door first and stops at the first place that works on a grid of 10 cm. It never aimed at the shortest shift, so the distance to it is not a fault. Their length is the way of the middle of the thing; whether it was turned by 90 degrees as well is not recorded. Here things only slide, by whole centimetres and never further than the longest of theirs, so a house that theirs opened with a turn may have no answer. A median counts a house without an answer as endless.'
    ]
  }
}

/** One size of robot in houses of one kind. */
function sizeOf(own, size, shapes, near) {
  const pockets = own.flatMap((h) => h.pockets),
    moves = pockets.filter((p) => p.kind === 'move'),
    // Where the proof does not apply nobody knows the least, so such a pocket does not count as close to it.
    over = (h) => h.pockets.flatMap((p) => (p.kind === 'move' && p.sure ? [p.cm - p.atLeast] : [])),
    close = (cm) => cm <= 100 * near + 1e-6,
    some = own.map((h) => ({ pockets: h.pockets.length, over: over(h), close: over(h).filter(close).length })),
    // Drawn again and again are whole houses, also those without a pocket.
    middle = (list) => {
      const all = list.flatMap((h) => h.over)
      return all.length ? median(all) : null
    },
    share = (list) => {
      let all = 0,
        good = 0
      for (const h of list) {
        all += h.pockets
        good += h.close
      }
      return all ? good / all : null
    },
    far = bootstrap(some, middle),
    near3 = bootstrap(some, share),
    part = (f) => (pockets.length ? pockets.filter(f).length / pockets.length : null),
    cm = moves.map((p) => p.cm).sort((a, b) => a - b),
    found = moves.filter((p) => p.byChance),
    sure = some.flatMap((h) => h.over),
    sum = (f) => own.reduce((s, h) => s + f(h), 0)
  return {
    size,
    shapes,
    homes: own.length,
    withPocket: own.filter((h) => h.pockets.length).length / own.length,
    stuck: own.filter((h) => h.stuck).length,
    lost: mean(own.map((h) => h.pockets.reduce((s, p) => s + p.area, 0) / h.open)),
    pockets: pockets.length,
    opened: part((p) => p.kind === 'move'),
    walls: part((p) => p.kind === 'walls'),
    dock: part((p) => p.kind === 'dock'),
    removable: pockets[0]?.removable === undefined ? null : part((p) => p.removable),
    cm: cm.length ? [0.5, 0.25, 0.75].map((q) => quantile(cm, q)) : null,
    drives: moves.length ? moves.filter((p) => p.drives).length / moves.length : null,
    moves: moves.length,
    sure: sure.length,
    over: far.value,
    overInterval: far.value === null ? null : interval(far),
    close: near3.value,
    closeInterval: near3.value === null ? null : interval(near3),
    closeOfOpened: sure.length ? sure.filter(close).length / sure.length : null,
    byChance: found.length ? median(found.map((p) => p.byChance - p.cm)) : null,
    foundByChance: moves.length ? found.length / moves.length : null,
    area: pockets.reduce((s, p) => s + p.area, 0),
    squares: own[0].squares ? { pockets: sum((h) => h.squares.pockets), area: sum((h) => h.squares.area) } : null
  }
}

export function summary(rows, { sizes, shapes = ['legs'], tries }, { near = 0.03, slack = 0.002 } = {}) {
  const bound = theBound(rows, slack),
    published = theRepairs(rows, near),
    text = [...bound.text],
    data = { bound: bound.data, sizes: [], repairs: published?.data ?? null, hypotheses: { H6: bound.H6 } },
    figures = {},
    dots = []
  for (const form of shapes) {
    const homes = rows.filter((r) => r.shapes === form).flatMap((r) => r.homes),
      left = homes.filter((h) => h.why),
      reasons = [...new Set(left.map((h) => h.why))].map(
        (why) => `${why} (${left.filter((h) => h.why === why).length})`
      ),
      lines = sizes.flatMap((size) => {
        const own = homes.filter((h) => h.size === size)
        return own.length ? [sizeOf(own, size, form, near)] : []
      }),
      cm = (l) => `${fixed(l.size * 100, 0)} cm`
    if (!lines.length) continue
    data.sizes.push(...lines)
    if (form === shapes[0])
      for (const { size, pockets = [] } of homes)
        for (const p of pockets.filter((p) => p.kind === 'move' && p.sure))
          dots.push({
            x: p.atLeast,
            y: p.cm,
            ...MARKS[sizes.indexOf(size)],
            name: `${p.what}, robot ${size * 100} cm: ${p.cm.toFixed(1)} cm, at least ${p.atLeast.toFixed(1)}`
          })
    text.push(
      `${new Set(homes.map((h) => h.home)).size - left.length} houses of ProcTHOR-10K, chairs and tables ${form === 'legs' ? 'on legs' : 'as solid boxes'}. Left out: ${reasons.join(', ') || 'none'}. A pocket is at least 0.25 square metres of floor behind a gap that is too narrow. Shares of the pockets in %, unless it says otherwise.`,
      table(
        [
          'Robot',
          'Homes',
          'with a pocket, %',
          'Floor lost, %',
          'Pockets',
          'Opened by one shift',
          'Walls in the way',
          'Only the dock in the way',
          'Opened by taking a thing away'
        ],
        lines.map((l) => [
          cm(l),
          l.homes,
          pc(l.withPocket),
          pc(l.lost, 2),
          l.pockets,
          pc(l.opened),
          pc(l.walls),
          pc(l.dock),
          pc(l.removable)
        ])
      ),
      'How far the shortest single shift found is from the least that can be enough (H5, a description and not a test):',
      table(
        [
          'Robot',
          'Shifts',
          'Median, cm',
          'middle half',
          'Over the least, median cm',
          '95 % interval',
          `At most ${100 * near} cm over it, % of all pockets`,
          '95 % interval',
          '% of those opened',
          'The robot gets through on squares of 2 cm, %'
        ],
        lines.map((l) => [
          cm(l),
          l.moves,
          l.cm ? fixed(l.cm[0]) : '',
          l.cm ? between(l.cm.slice(1)) : '',
          fixed(l.over),
          span(l.overInterval, 1),
          pc(l.close),
          span(l.closeInterval?.map((v) => 100 * v)),
          pc(l.closeOfOpened),
          pc(l.drives)
        ])
      )
    )
    const random = lines.filter((l) => l.foundByChance !== null && l.removable !== null)
    if (random.length)
      text.push(
        `Pushing a thing that helps around at random, ${tries} times for each pocket and by the same rules as the advice: ${random
          .map(
            (l) =>
              `at ${cm(l)} it found a way for ${pc(l.foundByChance)} % of the pockets that the advice opens, ${l.byChance === null ? 'none to compare' : `in the median ${fixed(Math.abs(l.byChance))} cm ${l.byChance < 0 ? 'shorter' : 'longer'}`}`
          )
          .join('; ')}.`
      )
    const squares = lines.filter((l) => l.squares)
    if (squares.length)
      text.push(
        `The same houses on squares of 2 cm instead of exact shapes: ${squares
          .map(
            (l) =>
              `at ${cm(l)} ${l.squares.pockets} pockets instead of ${l.pockets}, ${fixed(l.squares.area)} square metres instead of ${fixed(l.area)}`
          )
          .join('; ')}.`
      )
  }
  if (data.sizes.length)
    text.push(
      `H5 used to be a test: at 50 and at 76 cm half of the pockets were to open with a shift at most ${100 * near} cm longer than the least. It was made a description after 22 % (10 to 33) had been seen at 50 cm in houses for development.`
    )
  if (published) text.push(...published.text)

  const tooWide = sizes.filter((s) => !fits(s))
  if (tooWide.length)
    text.push(
      `Not measured: robots of ${tooWide.map((s) => s * 100).join(' and ')} cm. flatbot's geometry knows robots of up to ${LARGEST * 100} cm.`
    )
  if (dots.length || published)
    figures['e3-shifts'] = diagonal(
      [
        ...(dots.length ? [{ title: 'Pockets that one shift opens, cm', dots }] : []),
        ...(published ? [{ title: `Published repairs at ${100 * DISC} cm, cm`, dots: published.dots }] : [])
      ].map((panel) => ({ xLabel: 'the least that can be enough', yLabel: 'one shift', from: 0, ...panel })),
      {
        title: 'The smallest shift against its lower bound',
        note: `Houses of ProcTHOR-10K. No shift can lie under the line.${dots.length ? ` ${published ? 'Left: one' : 'One'} dot for each pocket, with the shortest shift that flatbot found.` : ''}${published ? ` ${dots.length ? 'Right: one' : 'One'} pair of dots for each house that Sokienah et al. (2026) opened; theirs was a search for any place that works.` : ''}`,
        keys: [
          ...sizes.flatMap((s, k) =>
            dots.some((d) => d.kind === MARKS[k].kind) ? [{ label: `robot ${s * 100} cm`, ...MARKS[k] }] : []
          ),
          ...(published
            ? [
                { label: 'published', ...THEIRS },
                { label: 'the shortest found here', ...HERE }
              ]
            : [])
        ]
      }
    )
  const best = rows.flatMap((r) => (r.best ? [r.best] : [])).sort((a, b) => b.gained - a.gained)[0]
  if (best) figures['e3-example'] = example(best)
  return { data, text, figures }
}

const example = (best) =>
  maps(
    [
      {
        map: best.maps[0],
        title: 'Before',
        note: `${fixed(best.pocket)} square metres behind a gap that is too narrow`
      },
      {
        map: best.maps[1],
        title: 'After',
        note: `${best.piece[0].toUpperCase()}${best.piece.slice(1)} moved by ${fixed(best.cm)} cm; under ${fixed(best.atLeast)} cm nothing helps`
      }
    ],
    {
      title: 'One piece of advice',
      note: `${best.home.replace('procthor-val:', 'Validation house ').replace('procthor:', 'Test house ')} of ProcTHOR-10K, a robot of ${best.size * 100} cm. The arrow is longer than the move.`,
      keys: [
        { label: 'it gets there', kind: 'clean', bar: true },
        { label: 'no room for it', kind: 'z', bar: true },
        { label: 'behind the gap', kind: 'b', bar: true },
        { label: 'the piece to move', kind: 'a', bar: true }
      ]
    }
  )
