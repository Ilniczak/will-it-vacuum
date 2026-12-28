// The walking robot. It knows the flat, but not where people left their things: it learns that only by seeing them.
// Honest limits: it knows its own position exactly, joints follow geometry and not motors, and nothing can slip or tip over.
import { random } from '../vacuum.js'
import { ITEMS, LOOSE, OPEN } from './items.js'
import { plan } from './planner.js'
import { SIZE, add, axes, into, len, mul, skeleton, stoop, sub, turn } from './body.js'

export const STEP = 1 / 60
export const JET = 0.09 // how far ahead of the spout the water comes down
export const FOV = 0.87,
  SIGHT = 5.5 // half the width of its view, and how far it recognises things
const PACE = 0.95,
  REST = { p: [0.03, 0.695, 0.235], yaw: 0, pitch: -1.35, roll: 0, fist: LOOSE },
  CARRY = { p: [0.33, 1.02, 0.2], yaw: 0, pitch: 0 },
  EARLY = 1.4, // what has to come first in a movement of the hand is done this much sooner than the rest
  TILT = -0.62 // of the watering can while it pours
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  smooth = (t) => t * t * t * (t * (6 * t - 15) + 10),
  mix = (a, b, t) => a + (b - a) * t

export class Humanoid {
  constructor(home, { seed = 3 } = {}) {
    this.home = home
    this.rnd = random(seed)
    const { x, y, th } = home.start
    Object.assign(this, {
      x,
      y,
      th,
      vx: 0,
      vy: 0,
      w: 0,
      time: 0,
      walked: 0,
      tick: 0,
      goals: [],
      steps: [],
      jobs: [],
      doing: null,
      events: [],
      stream: null,
      full: false,
      changed: false,
      busy: false,
      resting: true,
      path: [],
      left: Infinity, // metres still to walk
      using: -1, // the hand that is busy
      table: 0, // height of the surface it is busy at
      miss: 0
    })
    this.trunk = { h: SIZE.stand, back: 0, lean: 0, twist: 0, sway: 0, roll: 0, hipTurn: 0 }
    this.post = { h: SIZE.stand, back: 0, lean: 0 }
    this.head = { yaw: 0, pitch: 0 }
    this.gaze = null
    this.sweep = 0.22
    this.feet = [1, -1].map((s) => ({
      x: x - Math.sin(th) * SIZE.hip * s,
      y: y + Math.cos(th) * SIZE.hip * s,
      th,
      h: 0,
      pitch: 0,
      swing: null
    }))
    this.next = 0
    this.settle = 0
    // `tuck` is how close to the chest a hand holds its thing: 0 at ease, 1 where a wall is right in front.
    this.hands = [0, 1].map((i) => ({ ...this._rest(i), item: null, hold: null, tuck: 0 }))
    this.where = home.mess(this.rnd)
    this.poses = {}
    this.belief = Object.fromEntries(home.items.map((k) => [k, null]))
    this.checked = new Set() // spots it has looked at while something is missing
    this.fresh = new Set() // spots it has seen since the last command: older news may be out of date
    this.did = new Set() // kinds of goals reached since then: wipe, water, go
    this.asked = false // is there a job it has not reported as done?
    this._lay()
    this._crumbs()
    this.life = this._live()
    this._pose()
    this._look()
  }

  // ---------- what people do ----------
  /** Take goals from `understand`. Returns the ones it cannot take, with the reason. */
  command(goals) {
    if (goals.some((g) => g.kind === 'stop')) {
      this.goals = []
      this.asked = false
      this.changed = true
      return []
    }
    const bad = [],
      { home } = this
    for (const g of goals) {
      const place = home.place(g.place),
        item = g.any ? g.any.find((k) => home.homeOf[k]) : g.item
      if (['unclear', 'nowhere', 'cannot'].includes(g.kind)) {
        bad.push(g)
        continue
      }
      if (g.item && !home.homeOf[item]) {
        bad.push({ ...g, kind: 'absent' })
        continue
      }
      if (g.kind === 'at' && !home.accepts(place, item)) {
        bad.push({ ...g, kind: 'unfit' })
        continue
      }
      const q = { ...g }
      // "A mug" means whichever is easiest: one already known, not yet spoken for and not already there.
      if (q.any) {
        const used = this.goals.filter((o) => o.kind === 'at').map((o) => o.item),
          fit = q.any.filter((k) => home.homeOf[k] && !used.includes(k))
        q.item =
          fit.find((k) => this.belief[k] && !this.belief[k].startsWith(q.place + ':')) ||
          fit.find((k) => this.belief[k]) ||
          fit[0] ||
          item
        delete q.any
      }
      if (q.kind === 'at') this.goals = this.goals.filter((o) => !(o.kind === 'at' && o.item === q.item))
      if (q.kind === 'tidy') this.goals = this.goals.filter((o) => o.kind !== 'at' && o.kind !== 'clear')
      if (q.kind === 'wipe') Object.assign(q, home.wiping(q.place))
      if (q.kind === 'water') q.left = Object.keys(home.spots).filter((id) => id.startsWith('pour'))
      if (q.left && !(q.left.length && home.homeOf[q.kind === 'wipe' ? 'cloth' : 'can'])) {
        bad.push({ ...g, kind: 'cannot', what: q.kind })
        continue
      }
      if (['go', 'wipe', 'water', 'tidy'].includes(q.kind))
        this.goals = this.goals.filter((o) => o.kind !== q.kind || (q.kind === 'wipe' && o.place !== q.place))
      this.goals.push(q)
    }
    // Several surfaces to wipe: always the nearest one next.
    const wipes = this.goals.filter((g) => g.kind === 'wipe')
    this.goals = this.goals.filter((g) => g.kind !== 'wipe')
    for (let at = this; wipes.length; at = home.at(this.goals.at(-1).left[0]).stand) {
      const far = wipes.map((g) => home.far(at.x, at.y, g.left[0]))
      this.goals.push(...wipes.splice(far.indexOf(Math.min(...far)), 1))
    }
    if (this.goals.length) {
      this.asked = true
      this.changed = true
      this.resting = false
      this.missing = new Set()
      this.fresh = new Set()
      this.did = new Set()
    }
    return bad
  }

  /** Somebody scatters the things while the robot is not told. What it believes may now be wrong. */
  mess() {
    const keep = {}
    this.hands.forEach((h) => {
      if (h.item) keep[h.item] = 'hand'
    })
    this.where = this.home.mess(this.rnd, keep)
    this._lay()
    this._crumbs()
  }

  _lay() {
    for (const [k, id] of Object.entries(this.where))
      if (id !== 'hand') {
        const s = this.home.slots[id]
        this.poses[k] = { pos: [s.x, s.h, s.y], axes: axes(s.stand.th + (this.rnd() - 0.5) * 0.5) }
      }
  }
  _crumbs() {
    this.crumbs = []
    for (const s of Object.values(this.home.spots)) {
      if (!s.id.startsWith('wipe')) continue
      for (let i = 0; i < 26; i++) {
        const a = this.rnd() * 6.28,
          r = Math.sqrt(this.rnd()) * 0.2
        this.crumbs.push({ x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r, h: s.h, gone: false })
      }
    }
  }

  // ---------- eyes ----------
  _look() {
    const { eye, look } = this.pose,
      H = this.home
    let news = false
    const visible = (x, y, h) => {
      const d = Math.hypot(x - eye[0], y - eye[2])
      return (
        d < SIGHT &&
        (d < 0.75 || Math.abs(wrap(Math.atan2(y - eye[2], x - eye[0]) - look)) < FOV) &&
        H.sees(eye[0], eye[2], eye[1], x, y, h)
      )
    }
    for (const s of Object.values(H.slots)) {
      if (!visible(s.x, s.y, s.h + 0.05)) continue
      this.checked.add(s.id)
      this.fresh.add(s.id)
      for (const k of H.items) {
        if (this.where[k] === s.id) {
          if (this.belief[k] !== s.id) {
            this.belief[k] = s.id
            news = true
            this.events.push({ kind: 'seen', item: k, slot: s.id })
          }
        } else if (this.belief[k] === s.id) {
          this.belief[k] = null
          news = true
          this.checked = new Set([s.id])
          this.events.push({ kind: 'gone', item: k, slot: s.id })
        }
      }
    }
    if (news && this.goals.length && !this._nearly()) this.changed = true
  }
  /** One step away from something that is still right to do: that comes first, and only then does the news change the plan. */
  _nearly() {
    const { do: what, item, at } = this.doing || {}
    if (this.left > 1) return false
    if (what === 'pick') return this.belief[item] === at
    return what === 'place' && !Object.values(this.belief).includes(at)
  }

  // ---------- deciding ----------
  _think() {
    this.changed = false
    const p = plan({
      home: this.home,
      goals: this.goals,
      belief: this.belief,
      hands: this.hands.map((h) => h.item),
      full: this.full,
      here: this
    })
    this.steps = p.steps
    this.jobs = p.jobs
    this.unknown = p.unknown.filter((k) => !this.missing?.has(k))
    return p
  }

  *_live() {
    for (;;) {
      const p = this._think(),
        go = this.goals.find((g) => g.kind === 'go')
      if (p.problems.length) {
        for (const q of p.problems) {
          this.events.push(q)
          this.goals = this.goals.filter((g) => !(g.kind === 'at' && g.item === q.item))
        }
        continue
      }
      if (p.stuck) {
        this.events.push({ kind: 'stuck' })
        this.goals = []
        this.asked = false
        continue
      }
      if (this.steps.length) {
        this.busy = true
        yield* this._do(this.steps[0])
        continue
      }
      if (this.unknown.length) {
        this.busy = true
        yield* this._search(this.unknown)
        continue
      }
      // Before it says that a flat is tidy or a table clear, it goes and looks: somebody may have moved things meanwhile.
      const stale = Object.values(this.home.slots).filter(
        (s) =>
          !this.fresh.has(s.id) &&
          this.goals.some((g) =>
            g.kind === 'clear' ? s.place.id === g.place : g.kind === 'tidy' && Object.values(this.belief).includes(s.id)
          )
      )
      if (stale.length) {
        this.busy = true
        yield* this._peer(stale, [], this.fresh)
        continue
      }
      if (go) {
        this.busy = true
        this.doing = { do: 'go', place: go.place }
        if (yield* this._walk(go.place ? `${go.place}:0` : go)) {
          this.goals = this.goals.filter((g) => g !== go)
          this.did.add('go')
        }
        continue
      }
      if (this.goals.length) {
        for (const g of this.goals)
          if (g.kind === 'find' && this.belief[g.item])
            this.events.push({ kind: 'found', item: g.item, slot: this.belief[g.item] })
        this.goals = []
      }
      // Some goals are reached before the cloth or the can is back in its place: the job ends here, with empty hands.
      if (this.asked) this.events.push({ kind: 'done' })
      this.asked = false
      this.busy = false
      this.doing = null
      for (let i = 0; i < 90 && !this.changed; i++) yield
      if (!this.changed && !this.resting) {
        this.doing = { do: 'rest' }
        if (yield* this._walk('start')) {
          this.resting = true
          this.doing = null
        }
      }
      while (!this.changed) yield
    }
  }

  *_search(items) {
    const open = Object.values(this.home.slots).filter(
      (s) => !this.checked.has(s.id) && items.some((k) => this.home.accepts(s.place, k))
    )
    if (open.length) return yield* this._peer(open, items)
    for (const k of items) {
      this.missing.add(k)
      this.events.push({ kind: 'lost', item: k })
    }
    const tool = { wipe: 'cloth', water: 'can' }
    this.goals = this.goals.filter((g) => !items.includes(g.item) && !items.includes(tool[g.kind]))
  }

  /** Go and have a look at the nearest of these spots, until it is in `seen`. */
  *_peer(open, items, seen = this.checked) {
    const H = this.home,
      s = open.reduce((a, b) => (H.far(this.x, this.y, b.id) < H.far(this.x, this.y, a.id) ? b : a))
    this.doing = { do: 'search', items, at: s.id }
    this.sweep = 0.6
    if ((yield* this._walk(s.id, () => seen.has(s.id))) && !seen.has(s.id)) {
      this.gaze = [s.x, s.h, s.y]
      for (let i = 0; i < 40 && !seen.has(s.id); i++) yield
      seen.add(s.id)
      this.gaze = null
    }
    this.sweep = 0.22
  }

  *_do(step) {
    this.doing = step
    const place = this.home.at(step.at)
    if (!(yield* this._walk(step.at))) return
    this.gaze = [place.x, place.h + 0.04, place.y]
    this.table = place.h
    for (let i = 0; i < 14; i++) yield
    if (step.do === 'pick') yield* this._pick(step.item, place)
    else if (step.do === 'place') yield* this._place(step.item, place)
    else if (step.do === 'fill') yield* this._fill(place)
    else if (step.do === 'pour') yield* this._pour(place)
    else if (step.do === 'wipe') yield* this._wipe(place)
    this.gaze = null
    this.using = -1
    this.table = 0
  }

  // ---------- walking ----------
  *_walk(to, until) {
    const free = typeof to === 'object',
      spot = free ? to : null,
      stand = free ? { x: spot.x, y: spot.y, th: null } : this.home.at(to).stand
    this.path = free ? this.home.route(this.x, this.y, '', spot.road, spot) : this.home.route(this.x, this.y, to)
    for (;;) {
      if (this.changed || until?.()) {
        this.left = Infinity
        this.path = []
        return !this.changed
      }
      while (this.path.length > 1 && Math.hypot(this.path[0][0] - this.x, this.path[0][1] - this.y) < 0.08)
        this.path.shift()
      const [tx, ty] = this.path[0],
        d = Math.hypot(tx - this.x, ty - this.y)
      let left = d
      for (let i = 0; i < this.path.length - 1; i++)
        left += Math.hypot(this.path[i + 1][0] - this.path[i][0], this.path[i + 1][1] - this.path[i][1])
      this.left = left
      const dir = Math.atan2(ty - this.y, tx - this.x),
        want = left < 0.4 && stand.th !== null ? stand.th : left > 0.12 ? dir : this.th,
        off = wrap(want - this.th)
      if (left < 0.012 && Math.abs(off) < 0.02) {
        this.want = null
        this.path = []
        for (let i = 0; i < 60 && this.feet.some((f) => f.swing || this._stray(f) > 0.03); i++) yield
        return true
      }
      let v = Math.min(PACE, Math.sqrt(2 * 0.9 * left) * 0.8 + 0.02, (left / STEP) * 0.5)
      if (this.path.length > 1) {
        const [nx, ny] = this.path[1],
          bendy = Math.abs(wrap(Math.atan2(ny - ty, nx - tx) - dir))
        v = Math.min(v, 0.35 + d * 1.6 + PACE * Math.max(0, 1 - bendy))
      }
      if (left > 0.4) v *= clamp(1.25 - Math.abs(off) * 1.1, 0, 1) // turn first, then go
      this.want = { vx: Math.cos(dir) * v, vy: Math.sin(dir) * v, w: clamp(off * 5, -2, 2) }
      yield
    }
  }

  _ideal(f, lead = 0) {
    const s = f === this.feet[0] ? 1 : -1,
      th = this.th + this.w * lead,
      w = SIZE.hip + 0.012
    return { x: this.x + this.vx * lead - Math.sin(th) * w * s, y: this.y + this.vy * lead + Math.cos(th) * w * s, th }
  }
  _stray(f) {
    const q = this._ideal(f)
    return Math.hypot(q.x - f.x, q.y - f.y) + Math.abs(wrap(q.th - f.th)) * 0.12
  }

  // A foot on the floor never slides. The other one swings to where the body will be, so steps come out of the speed by themselves.
  _legs() {
    const speed = Math.hypot(this.vx, this.vy),
      going = speed > 0.06 || Math.abs(this.w) > 0.25,
      dur = mix(0.36, 0.44, clamp(speed / PACE, 0, 1))
    this.settle -= STEP
    let swinging = false
    for (const f of this.feet) {
      const s = f.swing
      if (!s) continue
      swinging = true
      s.t = Math.min(1, s.t + STEP / s.dur)
      const q = this._ideal(f, (1 - s.t) * s.dur + (going ? s.dur * 0.5 : 0)),
        k = s.t < 0.5 ? 2 * s.t * s.t : 1 - 2 * (1 - s.t) ** 2
      f.x = mix(s.x, q.x, k)
      f.y = mix(s.y, q.y, k)
      f.th = s.th + wrap(q.th - s.th) * k
      const stride = clamp(Math.hypot(q.x - s.x, q.y - s.y) / 0.6, 0.25, 1)
      f.h = Math.sin(Math.PI * s.t ** 0.8) * 0.075 * stride
      f.pitch =
        s.pitch * (1 - smooth(Math.min(1, s.t * 1.6))) +
        (going ? 0.28 * stride * smooth(clamp((s.t - 0.45) / 0.55, 0, 1)) : 0)
      if (s.t === 1) {
        f.swing = null
        f.h = 0
        this.next = f === this.feet[0] ? 1 : 0
        this.settle = 0.045
      }
    }
    if (!swinging && this.settle <= 0) {
      const stray = this.feet.map((f) => this._stray(f))
      let k = -1
      if (going) k = this.next
      else if (Math.max(...stray) > 0.02) k = stray[0] > stray[1] ? 0 : 1
      if (k >= 0) {
        const f = this.feet[k]
        f.swing = { t: 0, dur, x: f.x, y: f.y, th: f.th, pitch: f.pitch }
      }
    }
    const c = Math.cos(this.th),
      sn = Math.sin(this.th)
    for (const f of this.feet)
      if (!f.swing) {
        const ahead = (f.x - this.x) * c + (f.y - this.y) * sn
        f.pitch += ((ahead < -0.1 ? Math.max(-0.75, (ahead + 0.1) * 3.2) : 0) - f.pitch) * (f.pitch > 0 ? 0.3 : 0.45)
      }
  }

  // ---------- hands ----------
  _grip(item, i) {
    const g = ITEMS[item].grip,
      s = i ? -1 : 1
    return { ...g, off: [-g.back, g.up, g.out * s], roll: (g.roll * Math.PI) / 180, open: g.open || OPEN }
  }

  // Where the palm has to be so that the item stands on a spot of the room. Root frame.
  _palmFor(item, i, [x, h, y], lift = 0, spin = 0) {
    const s = i ? -1 : 1,
      p = into(axes(this.th), [x - this.x, 0, y - this.y]),
      yaw = Math.atan2(p[2] - s * SIZE.shoulder, p[0]) * 0.6 + spin,
      g = this._grip(item, i)
    return { p: add([p[0], h + lift, p[2]], turn(axes(yaw), g.off)), yaw, pitch: 0, roll: g.roll }
  }

  // Move a hand and bend the body along with it, on a smooth curve with no jerk at either end.
  *_reach(i, to, time, post, high = 0) {
    const h = this.hands[i],
      a = { p: h.p, yaw: h.yaw, pitch: h.pitch, roll: h.roll },
      b = { ...this.post },
      n = Math.max(1, Math.round(time / STEP)),
      ease = (u, first) => (first ? smooth(Math.min(1, u * EARLY)) : 1 - smooth(Math.min(1, (1 - u) * EARLY)))
    this.using = i // from here on this arm no longer swings with the steps
    for (let k = 1; k <= n; k++) {
      // Up before it is there and down after that: over the edge of a table and not through it. On the way out it first comes
      // to the middle, where nothing is in the way, and on the way back it goes to the side only when it is close to the body.
      const t = smooth(k / n),
        up = ease(k / n, to.p[1] > a.p[1]),
        side = ease(k / n, to.p[0] > a.p[0])
      h.p = [t, up, side].map((e, q) => mix(a.p[q], to.p[q], e))
      h.p[1] += Math.sin(Math.PI * t) * high
      h.yaw = mix(a.yaw, to.yaw, t)
      h.pitch = mix(a.pitch, to.pitch, up)
      h.roll = mix(a.roll, to.roll ?? a.roll, t)
      if (post) this.post = { h: mix(b.h, post.h, t), back: mix(b.back, post.back, t), lean: mix(b.lean, post.lean, t) }
      yield
    }
  }
  *_fingers(i, to, also) {
    const h = this.hands[i],
      a = h.fist
    for (let k = 1; k <= 18; k++) {
      const t = smooth(k / 18)
      h.fist = a.map((v, q) => mix(v, to[q], t))
      also?.(t)
      yield
    }
  }

  // How to bend for one hand to get to `to`, and to `via` on the way if the arm is long enough for both.
  _bendFor(to, i, via) {
    const wrist = (q) => add(q.p, axes(q.yaw, q.pitch)[0], -SIZE.palm),
      side = i ? -1 : 1,
      b = (via && stoop([wrist(to), wrist(via)], side)) || stoop([wrist(to)], side)
    if (!b) throw new Error(`Cannot reach ${to.p.map((v) => v.toFixed(2))}`)
    return b
  }
  _upright() {
    return { h: SIZE.stand, back: 0, lean: 0 }
  }
  /** How to hold a thing while walking. Where there is no room in front it comes closer, and a long spout turns inwards. */
  _carry(i, tuck = this._tuck(i)) {
    const it = this.hands[i].item,
      s = i ? -1 : 1
    return {
      p: [CARRY.p[0] - tuck * 0.13, CARRY.p[1], CARRY.p[2] * s],
      yaw: ITEMS[it]?.tip ? -s * tuck * (this.hands[1 - i].item ? 0.7 : 1.2) : 0,
      pitch: 0,
      roll: it ? this._grip(it, i).roll : 0
    }
  }
  /** The least tuck that keeps what this hand carries out of walls and furniture, here and where the robot will be in a moment. */
  _tuck(i) {
    const item = this.hands[i].item
    if (!item) return 0
    const { grip, tip } = ITEMS[item],
      front = Math.max(0.1, grip.back + (tip ? tip[0] + 0.03 : 0.08)) + 0.04,
      low = CARRY.p[1] - grip.up
    for (const tuck of [0, 0.5]) {
      const { p, yaw } = this._carry(i, tuck),
        clear = (lead, k, side) => this._under(add(p, turn(axes(yaw), [front * k, 0, side])), lead) < low
      if (
        [0, 0.18].every((lead) => [0, 0.25, 0.5, 0.75, 1].every((k) => clear(lead, k, -0.07) && clear(lead, k, 0.07)))
      )
        return tuck
    }
    return 1
  }
  /** The height of what stands under a point in front of the robot, now or `lead` seconds from now. */
  _under(p, lead = 0) {
    const [x, , y] = turn(axes(this.th + this.w * lead), p)
    return this.home.height(this.x + this.vx * lead + x, this.y + this.vy * lead + y)
  }
  _rest(i) {
    return { ...REST, p: [REST.p[0], REST.p[1], REST.p[2] * (i ? -1 : 1)] }
  }

  *_pick(item, place) {
    if (this.belief[item] !== place.id) return // it is not here after all; think again
    const i = this.hands[0].item ? 1 : this.hands[1].item ? 0 : place.stand.hand,
      at = this.poses[item].pos,
      g = this._grip(item, i)
    const to = this._palmFor(item, i, at),
      pre = this._palmFor(item, i, at, g.roll ? 0.12 : 0.1)
    if (!g.roll) {
      const beside = (wide) =>
          add(pre.p, turn(axes(pre.yaw), [g.side ? 0 : -0.06, g.side ? -0.06 : 0, (i ? -1 : 1) * wide])),
        wide = beside(g.side ? 0.09 : 0.03)
      pre.p = this._under(wide) > wide[1] ? beside(0) : wide // there may be a wall right next to it
    }
    const bent = this._bendFor(to, i, pre)
    yield* this._reach(i, pre, 0.95, bent, 0.06)
    yield* this._fingers(i, g.open)
    yield* this._reach(i, to, 0.4)
    this._pose()
    const hand = this.pose.palms[i],
      grasp = add(at, turn(axes(this.th + to.yaw), g.off))
    this.miss = Math.max(this.miss, len(sub(hand.pos, grasp)))
    // Closing fingers square a loosely lying book or can up with the hand, as they do in life. From then on it moves with the palm.
    const P = this.poses[item],
      was = Math.atan2(P.axes[0][2], P.axes[0][0]),
      off = wrap(this.th + to.yaw - was)
    yield* this._fingers(
      i,
      g.fist,
      ITEMS[item].round
        ? null
        : (t) => {
            P.axes = axes(was + off * t)
          }
    )
    const h = this.hands[i]
    h.item = item
    h.hold = { pos: into(hand.axes, sub(P.pos, hand.pos)), axes: P.axes.map((v) => into(hand.axes, v)) }
    this.where[item] = 'hand'
    this.belief[item] = null
    yield* this._reach(i, { ...to, p: add(to.p, [-0.04, 0.12, 0]) }, 0.45)
    yield* this._reach(i, this._carry(i), 0.85, this._upright(), 0.02)
  }

  *_place(item, place) {
    const i = this.hands.findIndex((h) => h.item === item),
      at = [place.x, place.h + 0.002, place.y],
      to = this._palmFor(item, i, at),
      pre = this._palmFor(item, i, at, 0.1)
    yield* this._reach(i, pre, 1, this._bendFor(to, i, pre), 0.05)
    yield* this._reach(i, to, 0.45)
    this._pose()
    this._carried()
    const h = this.hands[i]
    h.item = null
    h.hold = null
    this.where[item] = place.id
    this.belief[item] = place.id
    this.fresh.add(place.id)
    if (item === 'can') this.full = false
    const g = this._grip(item, i),
      out = this._palmFor(item, i, at, g.roll ? 0.14 : 0.1),
      s = i ? -1 : 1
    yield* this._fingers(i, g.open)
    if (!g.roll)
      yield* this._reach(
        i,
        { ...to, p: add(to.p, turn(axes(to.yaw), [g.side ? 0 : -0.1, 0.01, (g.side ? 0.1 : 0.02) * s])) },
        0.35
      )
    yield* this._reach(i, { ...out, p: add(out.p, [-0.12, 0.03, 0.04 * s]) }, 0.35)
    yield* this._fingers(i, LOOSE)
    yield* this._reach(i, this._rest(i), 0.8, this._upright())
  }

  // The spout points past the tap, not into it.
  *_fill(place) {
    const i = this.hands.findIndex((h) => h.item === 'can'),
      to = this._palmFor('can', i, [place.x, place.h, place.y], 0, i ? 0.7 : -0.7)
    yield* this._reach(i, to, 1.2, this._bendFor(to, i), 0.08)
    this.stream = 'tap'
    for (let k = 0; k < 150; k++) yield
    this.stream = null
    this.full = true
    yield* this._reach(i, this._carry(i), 1, this._upright(), 0.05)
  }

  // Holds the tilted can so that what leaves the spout comes down in the middle of the pot.
  *_pour(place) {
    const i = this.hands.findIndex((h) => h.item === 'can'),
      { off } = this._grip('can', i),
      { yaw } = this._palmFor('can', i, [place.x, place.h, place.y]),
      A = axes(yaw, TILT),
      mouth = add(turn(A, sub(ITEMS.can.tip, off)), [A[0][0], 0, A[0][2]], JET),
      [x, , z] = into(axes(this.th), [place.x - this.x, 0, place.y - this.y]),
      tip = { p: [x - mouth[0], place.h + 0.13 - mouth[1], z - mouth[2]], yaw, pitch: TILT, roll: 0 },
      over = { ...tip, p: add(tip.p, [-0.06, 0.03, 0]), pitch: 0 }
    yield* this._reach(i, over, 1.1, this._bendFor(over, i), 0.05)
    yield* this._reach(i, tip, 0.8, this._bendFor(tip, i))
    this.stream = 'pour'
    for (let k = 0; k < 190; k++) yield
    this.stream = null
    const g = this.goals.find((q) => q.kind === 'water')
    if (g) {
      g.left = g.left.filter((s) => s !== place.id)
      if (!g.left.length) {
        this.goals = this.goals.filter((q) => q !== g)
        this.full = false
        this.did.add('water')
        this.events.push({ kind: 'watered' })
      }
    }
    yield* this._reach(i, over, 0.6, this._bendFor(over, i))
    yield* this._reach(i, this._carry(i), 1, this._upright())
  }

  // Bends once, for the farthest point of the circle, and then only the arm goes round.
  *_wipe(place) {
    const i = this.hands.findIndex((h) => h.item === 'cloth'),
      palm = (dx, dy) => this._palmFor('cloth', i, [place.x + dx, place.h + 0.002, place.y + dy]),
      R = 0.14,
      N = 300,
      first = palm(0, 0),
      side = SIZE.shoulder * (i ? -1 : 1),
      away = Math.atan2(place.y - this.y - Math.cos(this.th) * side, place.x - this.x + Math.sin(this.th) * side)
    yield* this._reach(i, first, 1.1, this._bendFor(palm(Math.cos(away) * R, Math.sin(away) * R), i), 0.08)
    const h = this.hands[i]
    for (let k = 1; k <= N; k++) {
      const t = k / N,
        r = R * Math.sqrt(Math.sin(Math.PI * t)),
        a = t * Math.PI * 9,
        q = palm(Math.cos(a) * r, Math.sin(a) * r)
      h.p = q.p
      h.yaw = q.yaw
      const c = this.poses.cloth.pos
      for (const b of this.crumbs) if (!b.gone && Math.hypot(b.x - c[0], b.y - c[2]) < 0.1) b.gone = true
      yield
    }
    for (const b of this.crumbs) if (Math.hypot(b.x - place.x, b.y - place.y) < 0.25) b.gone = true
    const g = this.goals.find((q) => q.kind === 'wipe' && q.left.includes(place.id))
    if (g) {
      g.left = g.left.filter((s) => s !== place.id)
      if (!g.left.length) {
        this.goals = this.goals.filter((q) => q !== g)
        this.did.add('wipe')
        this.events.push({ kind: 'wiped', place: g.place })
      }
    }
    yield* this._reach(i, this._carry(i), 0.95, this._upright(), 0.04)
  }

  // ---------- one tick ----------
  step() {
    this.time += STEP
    this.tick++
    this.want = null
    this.life.next()
    const w = this.want || { vx: 0, vy: 0, w: 0 },
      dvx = w.vx - this.vx,
      dvy = w.vy - this.vy,
      dv = Math.hypot(dvx, dvy),
      lim = (this.want ? 1.8 : 4) * STEP,
      k = dv > lim ? lim / dv : 1
    this.vx += dvx * k
    this.vy += dvy * k
    this.w += clamp(w.w - this.w, -9 * STEP, 9 * STEP)
    // Momentum can carry the robot off its line when the plan changes: near furniture it gives way sideways.
    const H = this.home,
      close = 0.285 - H.clearance(this.x, this.y)
    if (close > 0) {
      const gx = H.clearance(this.x + 0.03, this.y) - H.clearance(this.x - 0.03, this.y),
        gy = H.clearance(this.x, this.y + 0.03) - H.clearance(this.x, this.y - 0.03),
        l = Math.hypot(gx, gy)
      if (l > 1e-4) {
        const ux = gx / l,
          uy = gy / l,
          need = close * 8 - (this.vx * ux + this.vy * uy)
        if (need > 0) {
          this.vx += ux * need
          this.vy += uy * need
        }
      }
    }
    this.walked += Math.hypot(this.vx, this.vy) * STEP
    this.x += this.vx * STEP
    this.y += this.vy * STEP
    this.th = wrap(this.th + this.w * STEP)
    this._legs()
    this._pose()
    this._carried()
    if (this.tick % 12 === 0) this._look()
  }

  // The rest of the body follows the feet: hips sink and sway with each step, the chest and the free arms swing against the legs.
  _pose() {
    const T = this.trunk,
      c = Math.cos(this.th),
      s = Math.sin(this.th),
      rel = this.feet.map((f) => [(f.x - this.x) * c + (f.y - this.y) * s, -(f.x - this.x) * s + (f.y - this.y) * c]),
      speed = Math.hypot(this.vx, this.vy) / PACE,
      still = Math.max(0, 1 - this.post.lean * 2)
    const load = this.feet.map((f) => (f.swing ? Math.max(0, 1 - Math.sin(Math.PI * f.swing.t) * 1.2) : 1)),
      sum = load[0] + load[1] || 1,
      sway = ((load[0] * rel[0][1] + load[1] * rel[1][1]) / sum) * 0.32 * Math.min(1, speed * 2 + 0.25),
      soft = (a, b, k) => a + (b - a) * k
    T.lean = this.post.lean + 0.05 * speed
    T.back = this.post.back
    T.sway = soft(T.sway, sway, 0.16)
    T.hipTurn = soft(T.hipTurn, clamp((rel[1][0] - rel[0][0]) * 0.32, -0.2, 0.2), 0.2)
    T.twist = soft(T.twist, clamp((rel[0][0] - rel[1][0]) * 0.28, -0.16, 0.16) * still, 0.15)
    T.roll = soft(T.roll, clamp((load[1] - load[0]) * 0.045 * speed, -0.06, 0.06), 0.2)
    let high = this.post.h
    this.feet.forEach((f, i) => {
      const side = i ? -1 : 1,
        lift = Math.max(0, -Math.sin(f.pitch)) * SIZE.ball * 0.95 + SIZE.ankle * Math.cos(f.pitch),
        hx = rel[i][0] + T.back - (f.pitch < 0 ? SIZE.ball * (Math.cos(f.pitch) - 1) : 0),
        hz = rel[i][1] - T.sway - side * SIZE.hip,
        L = (SIZE.thigh + SIZE.shin) * 0.992
      high = Math.min(high, f.h + lift + Math.sqrt(Math.max(0.01, L * L - hx * hx - hz * hz)))
    })
    T.h = high < T.h ? high : soft(T.h, high, 0.22)
    const sunk = SIZE.stand - T.h + SIZE.chest * (1 - Math.cos(T.lean)) // how far the shoulders have come down
    this.hands.forEach((h, i) => {
      h.tuck = soft(h.tuck, this._tuck(i), 0.15)
      if (i === this.using) return
      const f = rel[1 - i][0]
      if (!h.item) {
        const r = this._rest(i),
          sw = clamp(f * 0.95, -0.26, 0.26),
          p = add(r.p, [sw + T.lean * 0.15, Math.abs(sw) * 0.2 - sunk * 0.5, 0])
        h.p = h.p.map((v, q) => soft(v, p[q], 0.18))
        h.pitch = soft(h.pitch, r.pitch + sw * 1.6, 0.18)
        h.yaw = soft(h.yaw, 0, 0.1)
        h.roll = soft(h.roll, 0, 0.1)
        h.fist = h.fist.map((v, q) => soft(v, LOOSE[q], 0.1))
      } else {
        // What the other hand holds goes down with the shoulders, or it would end up in front of the face, but stays above
        // the table and whatever else is under it.
        const r = this._carry(i, h.tuck),
          under = Math.max(this.table, this._under(r.p), this._under(add(r.p, [0.1, 0, 0]))),
          room = r.p[1] - ITEMS[h.item].grip.up - 0.12 - under
        h.p = h.p.map((v, q) => soft(v, r.p[q] - (q === 1 ? clamp(sunk, 0, Math.max(0, room)) : 0), 0.12))
        h.yaw = soft(h.yaw, r.yaw, 0.12)
      }
    })
    let yaw = Math.sin(this.time * 1.5) * this.sweep * (this.busy ? 1 : 0.4),
      pitch = -0.12
    if (this.gaze && this.pose) {
      const e = this.pose.eye,
        g = into(axes(this.th), sub(this.gaze, e))
      yaw = Math.atan2(g[2], g[0])
      pitch = Math.atan2(g[1], Math.hypot(g[0], g[2]))
    } else if (this.path.length && Math.abs(this.w) > 0.3) yaw += clamp(this.w * 0.3, -0.5, 0.5)
    this.head.yaw = soft(this.head.yaw, clamp(yaw, -1.1, 1.1), 0.09)
    this.head.pitch = soft(this.head.pitch, clamp(pitch, -1.15, 0.4), 0.09)
    this.pose = skeleton(this)
  }

  _carried() {
    this.hands.forEach((h, i) => {
      if (!h.item) return
      const P = this.pose.palms[i]
      this.poses[h.item] = { pos: add(P.pos, turn(P.axes, h.hold.pos)), axes: mul(P.axes, h.hold.axes) }
    })
  }
}
