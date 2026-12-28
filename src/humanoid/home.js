// The flat as the walking robot knows it: the places where things can lie, where to stand for each of them, and how far apart they are.
import { flood, lineFree } from '../grid.js'
import { BODY, Ground } from './ground.js'
import { ITEMS } from './items.js'

export class Home extends Ground {
  /** @param map the height map, @param data places, spots, homes and seats: both as src/plan/home.js makes them */
  constructor(map, data) {
    super(map)
    const [x, y] = data.start.at
    this.start = { x, y, th: (data.start.heading * Math.PI) / 180 }
    this.rooms = data.rooms || []
    this.places = data.places
    this.seats = data.seats
    this.slots = {}
    this.spots = {}
    for (const p of data.places)
      p.slots.forEach(([x, y], i) => {
        if (p.r) this.put(x, y, p.r)
        this.slots[`${p.id}:${i}`] = { id: `${p.id}:${i}`, place: p, x, y, h: p.h }
      })
    const { tap, pour, wipe } = data.spots,
      spot = (id, { at: [x, y], ...s }) => (this.spots[id] = { id, x, y, ...s })
    if (tap) spot('tap', tap)
    pour.forEach((s, i) => spot('pour' + i, s))
    wipe.forEach((s, i) => spot('wipe' + i, s))
    /** Every thing this flat has, and where it belongs. */
    this.homeOf = Object.fromEntries(Object.entries(data.homes).map(([k, [p, i]]) => [k, `${p}:${i}`]))
    this.items = Object.keys(ITEMS).filter((k) => this.homeOf[k])

    this.walk(x, y)
    this.roads = new Map()
    for (const s of [...Object.values(this.slots), ...Object.values(this.spots)])
      if (!(s.stand = this.stand(s))) throw new Error(`Nowhere to stand for ${s.id}`)
  }

  at(id) {
    return this.slots[id] || this.spots[id] || (id === 'start' ? { id, stand: this.start } : null)
  }
  place(id) {
    return this.places.find((p) => p.id === id)
  }
  /** The spots to go over when wiping a place; without one, the surface people would mean. */
  wiping(place = this.spots.wipe0?.place) {
    return { place, left: Object.values(this.spots).flatMap((s) => (s.place && s.place === place ? [s.id] : [])) }
  }

  _road(id) {
    let r = this.roads.get(id)
    if (r) return r
    const { stand } = this.at(id)
    r = flood(this.g, this.free, this.clear, this._near(stand.x, stand.y))
    this.roads.set(id, r)
    return r
  }

  _near(x, y) {
    const g = this.g,
      c = g.at(x, y)
    if (this.free[c]) return c
    let best = -1,
      bd = Infinity
    for (let j = -8; j <= 8; j++)
      for (let i = -8; i <= 8; i++) {
        const q = g.at(x + i * 0.05, y + j * 0.05)
        if (q >= 0 && this.free[q] && i * i + j * j < bd) {
          bd = i * i + j * j
          best = q
        }
      }
    return best
  }

  /** Walking distance to a place, in metres. */
  far(x, y, id) {
    const c = this._near(x, y)
    return c < 0 ? Infinity : this._road(id).cost[c]
  }

  /** Way points from here to where the robot should stand for `id`. */
  route(x, y, id, road = this._road(id), stand = this.at(id).stand) {
    const g = this.g,
      raw = []
    for (let c = this._near(x, y); c >= 0; c = road.from[c]) raw.push(c)
    const out = []
    for (let i = 0; i < raw.length - 1;) {
      let j = Math.min(raw.length - 1, i + 80)
      while (j > i + 1 && !lineFree(g, this.free, raw[i], raw[j])) j--
      out.push([g.x(raw[j]), g.y(raw[j])])
      i = j
    }
    out.pop()
    out.push([stand.x, stand.y])
    return out
  }

  /** A free-standing spot for "go there", or null when no walkable floor is near. */
  spotNear(x, y) {
    const c = this._near(x, y)
    return c < 0 ? null : { x: this.g.x(c), y: this.g.y(c), road: flood(this.g, this.free, this.clear, c) }
  }

  /** Cushions are no place for crockery, and only the ball goes into the basket. */
  accepts(place, item) {
    return place.holds ? place.holds.includes(item) : !place.soft || !!ITEMS[item].flat
  }

  /** Scatter the things over the flat, one per spot and none where it belongs; in a very small flat some stay where they are. */
  mess(rnd, keep = {}) {
    const where = { ...keep },
      homes = new Set(Object.values(this.homeOf)),
      taken = new Set(Object.values(where)),
      pool = Object.values(this.slots).filter((s) => !homes.has(s.id)),
      used = {}
    for (const k of this.items) {
      if (where[k]) continue
      const fit = pool.filter(
          (s) => !taken.has(s.id) && this.accepts(s.place, k) && (k !== 'ball' || s.place.soft || s.h < 0.45)
        ),
        away = fit.filter((s) => s.place !== this.slots[this.homeOf[k]].place),
        ok = away.length ? away : fit
      const low = Math.min(...ok.map((s) => used[s.place.id] || 0)),
        few = ok.filter((s) => (used[s.place.id] || 0) === low),
        s = few[Math.floor(rnd() * few.length)] || this.slots[this.homeOf[k]]
      where[k] = s.id
      taken.add(s.id)
      used[s.place.id] = (used[s.place.id] || 0) + 1
    }
    return where
  }
}
