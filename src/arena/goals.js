// Small things to aim for with your own brain. Each looks at the notes of the race up to a moment. A `rival` has to be in the race too.
const before = (entries, t, share, rival) => {
  const own = entries.get('yours').when(share, t)
  if (own === null) return false
  const other = entries.get(rival).when(share, t)
  return other === null || own < other
}

export const GOALS = [
  {
    id: 'gentle',
    test: (entries, t) => {
      const e = entries.get('yours'),
        at = e.when(0.5, t)
      return at !== null && e.at(at).bumps === 0
    }
  },
  {
    id: 'quick',
    test: (entries, t) => {
      const at = entries.get('yours').when(0.8, t)
      return at !== null && at <= 20 * 60
    }
  },
  { id: 'greedy', rival: 'greedy', test: (entries, t) => before(entries, t, 0.9, 'greedy') },
  {
    id: 'home',
    test: (entries, t) => {
      const e = entries.get('yours')
      return e.end(t) !== null && e.over.docked && e.at(t).progress >= 0.9
    }
  },
  { id: 'flatbot', rival: 'flatbot', test: (entries, t) => before(entries, t, 0.95, 'flatbot') }
]
