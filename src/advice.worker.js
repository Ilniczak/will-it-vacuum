// Works out what to move and what every other size of robot would reach, away from the pages.
//
// In:  { id, plan }                  sizes: how much floor robots of all sizes reach
//      { id, plan, robot, places }   advice for some of fit()'s `blocked`
//      A later message makes an earlier one of the same kind pointless: it is dropped.
// Out: { id, sizes }                 see below
//      { id, k, advice }             for every place in turn, see advice.js
import { consult } from './advice.js'
import { SIZES, profile } from './profile.js'

const STEP = 0.005 // metres between two diameters: what the field on the page counts in
let latest = {}

/** { least, step, levels: [{ from, to, open, area: [m² for every diameter] }] }, or null when there is no dock. */
function sizes(plan) {
  const all = profile(plan)
  if (!all) return null
  const count = Math.round((SIZES.most - SIZES.least) / STEP) + 1
  return {
    least: SIZES.least,
    step: STEP,
    levels: all.levels.map(({ from, to, open }) => ({
      from,
      to,
      open,
      area: Array.from({ length: count }, (_, i) => all.area(SIZES.least + i * STEP, from))
    }))
  }
}

onmessage = ({ data: m }) => {
  const kind = m.places ? 'places' : 'sizes'
  latest[kind] = m.id
  // Later, so that a message that is waiting already is seen first.
  setTimeout(() => {
    if (latest[kind] !== m.id) return
    if (!m.places) return postMessage({ id: m.id, sizes: sizes(m.plan) })
    if (!m.places.length) return
    const ask = consult(m.plan, m.robot)
    const next = (k) => {
      if (latest[kind] !== m.id || k === m.places.length) return
      try {
        postMessage({ id: m.id, k, advice: ask(m.places[k]) })
      } finally {
        setTimeout(next, 0, k + 1) // a place it fails at must not cost the others their answers
      }
    }
    next(0)
  })
}
