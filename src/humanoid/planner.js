// From wishes to steps. A wish says how things should be; the planner works out what to carry where, in which order and with
// which hand. It tries every sensible order (A* over "how far along is each errand"), so the walk is the shortest there is.

/**
 * goals:  { kind: 'at', item, place, slot? } | { kind: 'tidy' } | { kind: 'clear', place } | { kind: 'wipe', place, left: ['wipe0', ...] }
 *         | { kind: 'water', left: ['pour0', ...] } | { kind: 'find', item }
 * belief: { item: slot id | null when unknown }, hands: [item | null, item | null]
 * spare: how many things may wait in a hand while the other hand wipes the place they go to
 */
export function errands({ home, goals, belief, hands, full }, spare = 1) {
  const dest = {},
    { items, homeOf } = home,
    slots = Object.values(home.slots),
    own = new Set(Object.values(homeOf)),
    problems = [],
    placeOf = (slot) => home.slots[slot]?.place,
    taken = (slot, but) => items.some((k) => k !== but && (dest[k] || belief[k]) === slot),
    /** A free spot for a thing: its own if it is among these, else rather nobody's. */
    free = (k, among) => {
      const open = among.filter((s) => !taken(s.id, k) && home.accepts(s.place, k))
      return (open.find((s) => s.id === homeOf[k]) || open.find((s) => !own.has(s.id)) || open[0])?.id
    },
    back = (k) => {
      dest[k] ??= homeOf[k]
    },
    wishes = goals.filter((g) => g.kind === 'at'),
    water = goals.find((g) => g.kind === 'water'),
    // One surface at a time: the next one follows with the cloth still in hand.
    wipe = goals.find((g) => g.kind === 'wipe'),
    wet = wipe && home.place(wipe.place)

  for (const q of wishes) if (q.slot) dest[q.item] = q.slot
  for (const q of wishes) {
    if (q.slot) continue
    const there = slots.filter((s) => s.place.id === q.place),
      pick = there.some((s) => s.id === belief[q.item]) ? belief[q.item] : free(q.item, there)
    if (pick) dest[q.item] = pick
    else problems.push({ kind: 'full', place: q.place, item: q.item })
  }
  if (goals.some((g) => g.kind === 'tidy')) {
    // What already stands where such things belong may stay on the very spot; the others then share the rest of that place,
    // best on their own spot, else on an empty one, else where something is about to leave.
    const lives = (k) => placeOf(homeOf[k])
    for (const k of items) if (lives(k) !== wet && placeOf(belief[k]) === lives(k)) dest[k] ??= belief[k]
    for (const k of items) {
      if (dest[k]) continue
      const kept = Object.values(dest),
        open = slots.filter((s) => s.place === lives(k) && !kept.includes(s.id)),
        pick =
          open.find((s) => s.id === homeOf[k]) || open.find((s) => !Object.values(belief).includes(s.id)) || open[0]
      dest[k] = pick?.id ?? homeOf[k]
    }
  }
  for (const q of goals)
    if (q.kind === 'clear' || q === wipe) for (const k of items) if (placeOf(belief[k])?.id === q.place) back(k)
  if (wipe) back('cloth')
  if (water) back('can')
  for (const k of hands) if (k) back(k)

  // What stands on a surface that is to be wiped has to leave it first, even if it belongs there afterwards. One hand holds the
  // cloth and the other can hold one such thing; any more find a clean place meanwhile. So does a thing in the hand that is meant
  // for a surface whose turn comes later, or whose cloth is not found yet.
  const known = (k) => hands.includes(k) || !!belief[k],
    dirty = goals.filter((g) => g.kind === 'wipe').map((g) => home.place(g.place)),
    later = dirty.filter((p) => p !== wet || !known('cloth')), // nothing is put there yet
    waiting = items
      .filter((k) => k !== 'cloth' && (hands.includes(k) || (placeOf(belief[k]) === wet && !later.includes(wet))))
      .filter((k) => dirty.includes(placeOf(dest[k])))
      .sort((a, b) => hands.includes(b) - hands.includes(a))
  waiting.forEach((k, i) => {
    if (i < spare && !later.includes(placeOf(dest[k]))) return
    const clean = slots.filter((s) => !dirty.includes(s.place) && !Object.values(belief).includes(s.id))
    dest[k] = free(k, clean) || dest[k]
  })
  // Whatever lies just where something else has to go makes room for it.
  for (const k of items) {
    if (dest[k] && dest[k] !== belief[k]) continue
    if (belief[k] && items.some((o) => o !== k && dest[o] === belief[k]))
      dest[k] = free(k, [home.slots[homeOf[k]]]) || free(k, slots) || homeOf[k]
  }

  const jobs = [],
    unknown = []
  for (const k of items) {
    if (!dest[k]) continue
    const held = hands.includes(k),
      from = held ? null : belief[k]
    if (!known(k)) {
      unknown.push(k)
      continue
    }
    if (!held && k !== 'cloth' && later.includes(placeOf(dest[k]))) continue // it waits until the surface is clean
    const tasks =
      k === 'cloth' && wipe
        ? wipe.left.map((at) => ({ do: 'wipe', item: k, at }))
        : k === 'can' && water
          ? [...(full ? [] : ['tap']), ...water.left].map((at) => ({ do: at === 'tap' ? 'fill' : 'pour', item: k, at }))
          : []
    if (from === dest[k] && !tasks.length && placeOf(from) !== wet) continue
    jobs.push({
      item: k,
      from,
      steps: [...(held ? [] : [{ do: 'pick', item: k, at: from }]), ...tasks, { do: 'place', item: k, at: dest[k] }]
    })
  }
  for (const q of goals) if (q.kind === 'find' && !known(q.item)) unknown.push(q.item)
  return { jobs, unknown: [...new Set(unknown)], problems }
}

/** The shortest order of all steps of all jobs that keeps the rules, or null when there is none. */
export function order(home, jobs, here) {
  const N = jobs.length
  if (!N) return []
  // Every place gets a number and every state too, so the search compares plain numbers and never measures a walk twice.
  const spots = [...new Set(jobs.flatMap((j) => j.steps.map((s) => s.at)))],
    P = spots.length,
    far = spots.map((a) => {
      const { x, y } = home.at(a).stand
      return spots.map((b) => (a === b ? 0 : home.far(x, y, b)))
    })
  far.push(spots.map((b) => home.far(here.x, here.y, b))) // from where it stands now
  const surface = (at) => home.at(at).place?.id ?? home.at(at).place, // a slot knows its place, a wiping spot the place's name
    steps = jobs.map((j) => j.steps.map((s) => ({ ...s, n: spots.indexOf(s.at), on: surface(s.at) }))),
    wiper = jobs.findIndex((j) => j.steps.some((s) => s.do === 'wipe')),
    base = []
  let size = P + 1
  for (const l of steps) {
    base.push(size)
    size *= l.length + 1
  }
  // The rules, worked out once: `need` holds a bit for every job whose thing has to be picked up before this step can be done,
  // `after` the last wipe of the surface a thing is put on.
  steps.forEach((l, k) =>
    l.forEach((s) => {
      const first = (i) => (s.do === 'wipe' ? steps[i][0].on === s.on : s.do === 'place' && jobs[i].from === s.at)
      s.need = jobs.reduce((m, j, i) => (i !== k && j.from !== null && first(i) ? m | (1 << i) : m), 0)
      s.after =
        s.do === 'place' && wiper >= 0 ? steps[wiper].findLastIndex((w) => w.do === 'wipe' && w.on === s.on) : -1
    })
  )
  // What is still ahead costs at least its handling, so the search heads for the end without missing anything shorter.
  const total = steps.reduce((a, l) => a + l.length, 0),
    best = new Float32Array(size).fill(Infinity),
    heap = [{ p: new Uint8Array(N), at: P, id: P, cost: 0, sum: 0, left: total, from: null, step: null }]
  best[P] = 0
  const push = (n) => {
    let i = heap.length
    heap.push(n)
    while (i) {
      const q = (i - 1) >> 1
      if (heap[q].sum <= n.sum) break
      heap[i] = heap[q]
      i = q
    }
    heap[i] = n
  }
  const pop = () => {
    const top = heap[0],
      n = heap.pop()
    if (heap.length) {
      let i = 0
      for (;;) {
        let m = 2 * i + 1
        if (m >= heap.length) break
        if (m + 1 < heap.length && heap[m + 1].sum < heap[m].sum) m++
        if (heap[m].sum >= n.sum) break
        heap[i] = heap[m]
        i = m
      }
      heap[i] = n
    }
    return top
  }
  while (heap.length) {
    const n = pop()
    if (n.cost > best[n.id]) continue
    if (!n.left) {
      const out = []
      for (let q = n; q.step; q = q.from) out.unshift(q.step)
      return out
    }
    let taken = 0,
      held = 0
    for (let i = 0; i < N; i++)
      if (jobs[i].from === null || n.p[i]) {
        taken |= 1 << i
        if (n.p[i] < steps[i].length) held++
      }
    for (let k = 0; k < N; k++) {
      const s = steps[k][n.p[k]]
      if (!s || s.need & ~taken || (s.do === 'pick' && held > 1) || (s.after >= 0 && n.p[wiper] <= s.after)) continue
      const cost = Math.fround(n.cost + far[n.at][s.n] + HANDLE),
        id = n.id - n.at + s.n + base[k]
      if (best[id] <= cost) continue
      const p = n.p.slice()
      p[k]++
      best[id] = cost
      const left = n.left - 1
      push({ p, at: s.n, id, cost, sum: cost + left * HANDLE, left, from: n, step: jobs[k].steps[n.p[k]] })
    }
  }
  return null
}
const HANDLE = 0.3 // metres of walking that picking something up or putting it down is worth

/** The whole plan: ordered steps, what still has to be found, what cannot be done, and whether no order at all would work. */
export function plan(state) {
  for (const spare of [1, 0]) {
    const e = errands(state, spare),
      steps = order(state.home, e.jobs, state.here)
    if (steps || !spare) return { ...e, steps: steps || [], stuck: !steps }
  }
}
