// The to-do list: the planner's many small steps told as errands, one line per thing. What is finished stays on the list, ticked
// off, until the next job begins.

const ORDER = ['now', 'held', 'wait', 'lost']

export class Todo {
  constructor(home) {
    this.home = home
    this.rows = []
  }

  /** A new job: ticked lines go, unless the robot is still in the middle of something. */
  begin(busy) {
    if (!busy) this.rows = []
  }

  /**
   * @returns rows { key, kind: 'carry' | 'wipe' | 'water' | 'find' | 'go', item, state: 'lost' | 'wait' | 'now' | 'held' | 'done' },
   *   with from and to (places) for carrying, places for wiping, plants for watering. Finished ones come first, then in order of work.
   */
  update(bot) {
    const { home } = this,
      placeAt = (slot) => home.slots[slot]?.place,
      held = bot.hands.map((h) => h.item),
      at = (item) => bot.steps.findIndex((s) => s.item === item),
      old = (key) => this.rows.find((r) => r.key === key && r.state !== 'done'),
      wishes = (kind) => bot.goals.filter((g) => g.kind === kind),
      open = []
    // The cloth and the can stand for a whole job; once it is done, putting them away is an errand of its own.
    const errand = (item, slot, from, state, wiping, plants) => {
      const kind = wiping.length ? 'wipe' : plants ? 'water' : 'carry',
        key = `${kind}:${item}`,
        before = old(key)
      open.push({
        key,
        kind,
        item,
        slot,
        to: placeAt(slot),
        from: from ? placeAt(from) : before?.from,
        places: [...new Set([...(before?.places || []), ...wiping.map((id) => home.place(id))])],
        plants: Math.max(plants, before?.plants || 0),
        state
      })
    }
    for (const j of [...bot.jobs].sort((a, b) => at(a.item) - at(b.item)))
      errand(
        j.item,
        j.steps.at(-1).at,
        j.from,
        bot.doing?.item === j.item ? 'now' : held.includes(j.item) ? 'held' : 'wait',
        j.item === 'cloth' ? wishes('wipe').map((g) => g.place) : [],
        j.steps.filter((s) => s.do === 'pour').length
      )
    if (bot.goals.length)
      for (const k of bot.unknown || []) {
        const wish = wishes('at').find((g) => g.item === k),
          wiping = k === 'cloth' ? wishes('wipe').map((g) => g.place) : [],
          plants = k === 'can' ? wishes('water').flatMap((g) => g.left).length : 0,
          put = wish || wiping.length || plants || wishes('tidy').length
        if (put) errand(k, wish ? wish.slot || `${wish.place}:0` : home.homeOf[k], null, 'lost', wiping, plants)
        else open.push({ key: `find:${k}`, kind: 'find', item: k, state: 'lost' })
      }
    if (wishes('go').length) open.push({ key: 'go', kind: 'go', state: bot.doing?.do === 'go' ? 'now' : 'wait' })

    const done = this.rows
      .filter((r) => !open.some((o) => o.key === r.key) && (r.state === 'done' || this._finished(r, bot)))
      .map((r) => ({ ...r, state: 'done' }))
    open.sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state))
    return (this.rows = [...done, ...open])
  }

  // A line can also vanish because it was cancelled or because the thing turned up elsewhere. Then it gets no tick.
  _finished(r, bot) {
    if (r.kind === 'carry') return !!bot.belief[r.item] && this.home.slots[bot.belief[r.item]].place === r.to
    if (r.kind === 'find') return !!bot.belief[r.item]
    return bot.did.has(r.kind)
  }

  get finished() {
    return this.rows.filter((r) => r.state === 'done').length
  }
}
