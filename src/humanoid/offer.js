// What this flat has to offer: the big jobs that make sense in it, and a few sentences to try, all of which will work.

/** The jobs that can be done here, with their labels and the words for the robot: [{ id, label, say }]. */
export function jobs(home, t) {
  const has = (k) => !!home.homeOf[k],
    top = home.place(home.wiping().place),
    plants = Object.keys(home.spots).filter((id) => id.startsWith('pour')).length
  return [
    home.items.length ? { id: 'tidy', label: t.tidy, say: t.say.tidy } : null,
    home.seats && { id: 'set', label: t.set, say: t.say.set },
    top && has('cloth') ? { id: 'wipe', label: t.wipe(top), say: t.say.wipe(top) } : null,
    plants && has('can') ? { id: 'water', label: t.water(plants), say: t.say.water } : null
  ].filter(Boolean)
}

/** Sentences to try. Every one names things and places of this flat. */
export function examples(home, t) {
  const find = (...kinds) => kinds.map((k) => home.places.find((p) => p.kind === k)).find(Boolean),
    has = (k) => !!home.homeOf[k],
    sofa = find('sofa', 'armchair', 'bed', 'coffee', 'table'),
    wiped = home.places.filter((p) => home.wiping(p.id).left.length),
    second = wiped.find(
      (p) => p.id !== home.wiping().place && ['coffee', 'desk', 'island', 'dresser', 'tv'].includes(p.kind)
    ),
    bedside = find('bedside', 'desk', 'dresser')
  return [
    has('remote') && sofa && t.bring('remote', sofa),
    has('book') && bedside && t.bring('book', bedside),
    has('ball') && t.whereIs('ball'),
    has('cloth') && has('book') && second && t.chain(second, 'book')
  ].filter(Boolean)
}
